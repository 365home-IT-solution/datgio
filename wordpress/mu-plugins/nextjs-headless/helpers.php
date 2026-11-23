<?php
/**
 * Hàm dùng chung.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Plugin SEO đang hoạt động: yoast | rankmath | none.
 */
function nextjs_seo_provider() {
	if ( defined( 'WPSEO_VERSION' ) ) {
		return 'yoast';
	}
	if ( class_exists( 'RankMath' ) || defined( 'RANK_MATH_VERSION' ) ) {
		return 'rankmath';
	}
	return 'none';
}

/**
 * Đọc option Yoast an toàn.
 */
function nextjs_yoast_option( $key, $default_value = null ) {
	if ( class_exists( 'WPSEO_Options' ) ) {
		return WPSEO_Options::get( $key, $default_value );
	}
	return $default_value;
}

/**
 * Đọc option Rank Math: nhóm general | titles | sitemap.
 */
function nextjs_rankmath_option( $group, $key, $default_value = null ) {
	$options = get_option( 'rank-math-options-' . $group, array() );
	return ( is_array( $options ) && isset( $options[ $key ] ) && '' !== $options[ $key ] ) ? $options[ $key ] : $default_value;
}

/**
 * Chuỗi rỗng → null.
 */
function nextjs_nullable( $value ) {
	if ( is_string( $value ) ) {
		$value = trim( $value );
	}
	return ( null === $value || '' === $value || false === $value ) ? null : $value;
}

/**
 * Đường dẫn tương đối so với home_url (vd https://cms.x/blog/a/ → /blog/a/).
 */
function nextjs_relative_path( $url ) {
	$home = untrailingslashit( home_url() );
	if ( 0 === strpos( $url, $home ) ) {
		$url = substr( $url, strlen( $home ) );
	}
	$path = wp_parse_url( $url, PHP_URL_PATH );
	return $path ? $path : '/';
}

/**
 * Chuẩn hoá đường dẫn: có "/" đầu, có "/" cuối (trừ khi là file), bỏ query.
 */
function nextjs_normalize_path( $path ) {
	$path = '/' . ltrim( (string) wp_parse_url( $path, PHP_URL_PATH ), '/' );
	if ( ! preg_match( '/\.[a-z0-9]{2,5}$/i', $path ) ) {
		$path = trailingslashit( $path );
	}
	return $path;
}
