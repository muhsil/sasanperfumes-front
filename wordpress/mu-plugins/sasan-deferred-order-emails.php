<?php
/**
 * Plugin Name: Sasan Deferred Order Emails
 * Description: Queue UAE order emails so SMTP does not delay checkout responses.
 */
defined( 'ABSPATH' ) || exit;

add_filter( 'woocommerce_defer_transactional_emails', function ( $defer ) {
    return 1 === get_current_blog_id() ? true : $defer;
} );

// Headless REST orders do not visit wp-admin, where Action Scheduler normally
// starts its async runner. Kick it after WooCommerce has persisted the queue.
add_action( 'shutdown', function () {
    if ( 1 !== get_current_blog_id() || ! defined( 'REST_REQUEST' ) || ! REST_REQUEST
        || ! class_exists( 'ActionScheduler_AsyncRequest_QueueRunner' ) ) {
        return;
    }
    if ( ! ActionScheduler::lock()->is_locked( 'async-request-runner' )
        && ActionScheduler::lock()->set( 'async-request-runner' ) ) {
        $runner = new ActionScheduler_AsyncRequest_QueueRunner( ActionScheduler::store() );
        $runner->maybe_dispatch();
    }
}, 101 );
