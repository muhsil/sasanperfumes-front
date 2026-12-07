<?php
/**
 * Plugin Name: Sasan FluentSMTP Primary Transport
 * Description: Let the configured UAE transactional relay control sender and transport.
 */
defined( 'ABSPATH' ) || exit;

add_action( 'plugins_loaded', function () {
    if ( 1 !== get_current_blog_id() || ! defined( 'FLUENTMAIL_PLUGIN_FILE' ) ) {
        return;
    }
    $settings = get_option( 'fluentmail-settings', array() );
    $connection = $settings['misc']['default_connection'] ?? '';
    $provider = $settings['connections'][ $connection ]['provider_settings'] ?? array();
    if ( 'smtp.zeptomail.com' !== ( $provider['host'] ?? '' )
        || empty( $provider['sender_email'] ) || empty( $provider['username'] ) ) {
        return;
    }

    // Keep the legacy configuration available as a fallback, without letting
    // its closures overwrite the active relay's sender or PHPMailer settings.
    global $wp_filter;
    foreach ( array( 'wp_mail_from', 'wp_mail_from_name', 'phpmailer_init', 'pre_wp_mail', 'wp_mail' ) as $name ) {
        if ( ! isset( $wp_filter[ $name ] ) ) {
            continue;
        }
        foreach ( $wp_filter[ $name ]->callbacks as $priority => $callbacks ) {
            foreach ( $callbacks as $callback ) {
                $fn = $callback['function'];
                if ( $fn instanceof Closure
                    && 'sasan-smtp-mailer.php' === basename( ( new ReflectionFunction( $fn ) )->getFileName() ?: '' ) ) {
                    remove_filter( $name, $fn, $priority );
                }
                // This template helper attempts PHP mail() twice before the
                // configured SMTP relay, bypassing its logs and daily quota.
                if ( is_array( $fn ) && $fn[0] instanceof sasanperfumes_Email_Templates
                    && ( ( 'pre_wp_mail' === $name && 'maybe_send_mail_directly' === $fn[1] )
                        || ( 'wp_mail' === $name && 'prepare_large_order_email_for_php_mail' === $fn[1] ) ) ) {
                    remove_filter( $name, $fn, $priority );
                }
            }
        }
    }
}, 9999 );
