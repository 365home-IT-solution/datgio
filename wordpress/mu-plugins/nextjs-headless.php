<?php
/**
 * Plugin Name: Next.js Headless Bridge (365home)
 * Description: WordPress chỉ quản lý bài viết + SEO cho frontend Next.js: REST thiết lập SEO, SEO từng bài, redirect, webhook revalidate, xem trước bản nháp.
 * Version:     2.0.0
 * Requires PHP: 7.4
 *
 * Cài đặt: copy file này VÀ thư mục `nextjs-headless/` vào wp-content/mu-plugins/, rồi khai báo trong wp-config.php:
 *
 *   define( 'NEXTJS_URL', 'https://365home.vn' );               // domain frontend, không có "/" cuối
 *   define( 'NEXTJS_REVALIDATE_SECRET', '...giống WORDPRESS_REVALIDATE_SECRET...' );
 *   define( 'NEXTJS_PREVIEW_SECRET', '...giống WORDPRESS_PREVIEW_SECRET...' );
 *   define( 'NEXTJS_REDIRECT_FRONTEND', true );                 // mặc định true: giao diện WP → 301 sang Next
 *   define( 'NEXTJS_API_KEY', '...giống WORDPRESS_API_KEY...' );  // khoá REST API cho server Next.js
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'NEXTJS_HEADLESS_VERSION', '2.0.0' );

foreach ( array( 'helpers', 'api-lock', 'seo-settings', 'post-seo', 'seo-pages', 'rankmath', 'rankmath-analysis', 'redirects', 'webhooks', 'frontend' ) as $nextjs_module ) {
	require __DIR__ . '/nextjs-headless/' . $nextjs_module . '.php';
}
unset( $nextjs_module );
