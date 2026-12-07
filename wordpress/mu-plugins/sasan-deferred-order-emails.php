<?php
/**
 * Plugin Name: Sasan Deferred Order Emails
 * Description: Queue UAE order emails so SMTP does not delay checkout responses.
 */
defined( 'ABSPATH' ) || exit;

add_filter( 'woocommerce_defer_transactional_emails', function ( $defer ) {
    return 1 === get_current_blog_id() ? true : $defer;
} );
