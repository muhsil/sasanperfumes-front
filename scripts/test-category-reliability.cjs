const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function compile(code, globals = {}) {
  const context = { exports: {}, Headers, Response, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, console: {warn(){}}, ...globals };
  vm.runInNewContext(ts.transpile(code, {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}), context);
  return context;
}
const read = path => fs.readFileSync(path, 'utf8');
const cache = compile(read('src/lib/utils/promiseCache.ts')).exports;
const src = read('src/lib/api/woocommerce.ts');
const getProducts = src.slice(src.indexOf('export async function getProducts(params?'), src.indexOf('// Memoized version for request deduplication (used when same product'));
async function productFailureTest(strict) {
  let calls=0;
  const c=compile(getProducts, {
    productsRequestCache:new Map(), PRODUCTS_CACHE_TTL_MS:300000, getCachedPromise:cache.getCachedPromise,
    fetchAPIWithPagination:async()=>{calls++;if(calls===1)throw Error('temporary upstream failure');return {data:[{id:1,slug:'one'}],total:1,totalPages:1};},
    requestMarketForLocale:async()=>'', extractMarketFromHost:()=>undefined, detectMarketFromRequest:async()=>undefined,
    formatFetchError:String,deduplicateWPMLTranslations:x=>x, localizeMarketProducts:x=>x,
  });
  const params={locale:'en',frontendHost:'sasanperfumes.com',throwOnError:strict};
  if(strict)await assert.rejects(c.exports.getProducts(params));else assert.equal((await c.exports.getProducts(params)).products.length,0);
  assert.equal((await c.exports.getProducts(params)).products.length,1,'Failure must not cache an empty catalogue');
  assert.equal(calls,2);
}
async function retryTest(sequence, expectedCalls, rejects=false) {
  let calls=0;const used=[];
  const fn=src.slice(src.indexOf('async function fetchStoreAPI<'),src.lastIndexOf('/**', src.indexOf(' * Strips the fields')));
  const c=compile(fn+'\nexports.fetchStoreAPI=fetchStoreAPI;',{
    buildStoreAPIUrls:()=>['https://cms.example/sa/products'],cmsApiOrigin:()=> 'https://cms.example',backendHeaders:x=>x,
    disableRuntimeCache:false,fetchWithTimeout:async(url,options)=>{used.push({url,options});const status=sequence[calls++];if(status==='timeout')throw Error('timeout');return new Response('[]',{status});},
    parseJsonResponse:r=>r.json(),formatFetchError:String,
  });
  if(rejects)await assert.rejects(c.exports.fetchStoreAPI('/products',{},'sa'));else await c.exports.fetchStoreAPI('/products',{},'sa');
  assert.equal(calls,expectedCalls);assert(used.every(x=>x.url===used[0].url));
  if(calls===2)assert.equal(used[1].options.cache,'no-store');
}
async function routingTest() {
 const config={locales:['en','ar'],defaultLocale:'en',url:'https://sasanperfumes.com'};
 const c=compile(read('src/proxy.ts'),{require:n=>n==='next/server'?require('next/server'):{siteConfig:config}});
 const {NextRequest}=require('next/server');
 function request(path,referer,extra={}) {return c.exports.proxy(new NextRequest('https://sasanperfumes.com'+path,{headers:{host:'sasanperfumes.com',referer,...extra}}));}
 const main=request('/en/category/perfumes','https://sasanperfumes.com/sa/en/category/perfumes',{'x-market':'sa'});
 assert.equal(main.headers.get('x-middleware-rewrite'),null,'Main page must not be rewritten using the previous market');
 assert.equal(main.headers.get('x-middleware-request-x-market'),null);
 assert.equal(main.headers.get('x-middleware-request-x-frontend-host'),'sasanperfumes.com');
 const sa=request('/sa/en/category/perfumes','https://sasanperfumes.com/en');
 assert(new URL(sa.headers.get('x-middleware-rewrite')).searchParams.get('__market')==='sa');
 const api=request('/api/products','https://sasanperfumes.com/sa/en/category/perfumes');
 assert(new URL(api.headers.get('x-middleware-rewrite')).searchParams.get('__market')==='sa','API calls keep their market context');
}
async function categoryFailureTest() {
  const fn=src.slice(src.indexOf('export async function getProductsByCategory('),src.indexOf('// Get products filtered by a fragrance note'));
  const c=compile(fn, {getCategoryBySlug:async()=>({id:163}),getCategories:async()=>[],sortCategoryMatches:x=>x,
    getProducts:async p=>{assert.equal(p.throwOnError,true);if(p.page===2)throw Error('page two failed');return {products:[{id:1}],total:2,totalPages:2};}});
  await assert.rejects(c.exports.getProductsByCategory('perfumes',{fetchAllPages:true,locale:'en'}),'Pagination failures must not produce a partial category');
}
async function hostTest() {
  const h=new Headers({'x-frontend-host':'sasanperfumes.com','referer':'https://sasanperfumes.com/sa/en'});
  const c=compile(read('src/lib/market/server.ts'),{require:n=>n==='next/headers'?{headers:async()=>h}:{normalizeMarketHost:x=>(x||'').replace(/^https?:\/\//,''),getMarketByHost:x=>x}});
  assert.equal(await c.exports.getRequestFrontendHost(),'sasanperfumes.com','A main-site routed host must override a foreign referrer');
  assert.equal(await c.exports.getRequestFrontendHost('qa'),'sasanperfumes.com/qa');
  h.set('x-frontend-host','sasanperfumes.com/sa');
  assert.equal(await c.exports.getRequestFrontendHost(),'sasanperfumes.com/sa');
}
(async()=>{await productFailureTest(true);await productFailureTest(false);await retryTest([503,200],2);await retryTest(['timeout',200],2);await retryTest([503,503],2,true);await routingTest();await hostTest();await categoryFailureTest();console.log('PASS: failed catalogue cache eviction, bounded same-market retries, and URL-owned market routing');})().catch(e=>{console.error(e);process.exitCode=1;});

