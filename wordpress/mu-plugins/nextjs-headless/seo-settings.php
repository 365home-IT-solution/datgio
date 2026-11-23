<?php
/**
 * GET /wp-json/nextjs/v1/seo — thiết lập SEO toàn cục (chỉ dữ liệu công khai).
 * Không gồm tên site, logo giao diện, menu: những thứ đó thuộc Next.js.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'nextjs/v1',
			'/seo',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'permission_callback' => '__return_true',
				'callback'            => 'nextjs_rest_seo_settings',
			)
		);
	}
);

/**
 * Lấy giá trị content="" nếu người dùng dán cả thẻ <meta> vào ô xác minh.
 */
function nextjs_verification_code( $value ) {
	$value = trim( (string) $value );
	if ( preg_match( '/content=["\']([^"\']+)["\']/i', $value, $m ) ) {
		$value = $m[1];
	}
	return nextjs_nullable( sanitize_text_field( $value ) );
}

function nextjs_rest_seo_settings() {
	$provider = nextjs_seo_provider();

	$data = array(
		'plugin_version'      => NEXTJS_HEADLESS_VERSION,
		// Chỉ dùng để kiểm tra: Yoast/Rank Math ghép tên này vào title (%%sitename%%)
		'site_name'           => html_entity_decode( get_bloginfo( 'name' ), ENT_QUOTES ),
		'provider'            => $provider,
		// Settings → Reading → "Ngăn chặn các công cụ tìm kiếm đánh chỉ mục"
		'blog_public'         => (bool) get_option( 'blog_public' ),
		'locale'              => get_locale(),
		'timezone'            => wp_timezone_string(),
		'posts_per_page'      => (int) get_option( 'posts_per_page', 10 ),
		'permalink_structure' => (string) get_option( 'permalink_structure' ),
		'category_base'       => get_option( 'category_base' ) ? get_option( 'category_base' ) : 'category',
		'tag_base'            => get_option( 'tag_base' ) ? get_option( 'tag_base' ) : 'tag',
		'verification'        => array(),
		'social'              => array(),
		'organization'        => null,
		'breadcrumbs'         => array(
			'enabled'   => false,
			'home'      => null,
			'separator' => null,
		),
		'archives'            => array(
			'category' => array( 'noindex' => false ),
			'post_tag' => array( 'noindex' => false ),
			'author'   => array(
				'noindex'  => false,
				'disabled' => false,
			),
		),
	);

	if ( 'yoast' === $provider ) {
		$data['verification'] = array(
			'google'    => nextjs_verification_code( nextjs_yoast_option( 'googleverify' ) ),
			'bing'      => nextjs_verification_code( nextjs_yoast_option( 'msverify' ) ),
			'yandex'    => nextjs_verification_code( nextjs_yoast_option( 'yandexverify' ) ),
			'baidu'     => nextjs_verification_code( nextjs_yoast_option( 'baiduverify' ) ),
			'pinterest' => nextjs_verification_code( nextjs_yoast_option( 'pinterestverify' ) ),
		);

		$social  = array();
		$fb      = nextjs_yoast_option( 'facebook_site' );
		$twitter = nextjs_yoast_option( 'twitter_site' );
		if ( $fb ) {
			$social[] = $fb;
		}
		if ( $twitter ) {
			$social[] = 0 === strpos( $twitter, 'http' ) ? $twitter : 'https://x.com/' . ltrim( $twitter, '@' );
		}
		foreach ( (array) nextjs_yoast_option( 'other_social_urls', array() ) as $url ) {
			if ( $url ) {
				$social[] = $url;
			}
		}
		$data['social'] = array_values( array_unique( array_map( 'esc_url_raw', $social ) ) );

		if ( 'company' === nextjs_yoast_option( 'company_or_person', 'company' ) ) {
			$data['organization'] = array(
				'type' => 'Organization',
				'name' => nextjs_nullable( nextjs_yoast_option( 'company_name' ) ),
				'logo' => nextjs_nullable( nextjs_yoast_option( 'company_logo' ) ),
			);
		} else {
			$user                 = get_userdata( (int) nextjs_yoast_option( 'company_or_person_user_id' ) );
			$data['organization'] = array(
				'type' => 'Person',
				'name' => $user ? $user->display_name : null,
				'logo' => nextjs_nullable( nextjs_yoast_option( 'person_logo' ) ),
			);
		}

		$data['breadcrumbs'] = array(
			'enabled'   => (bool) nextjs_yoast_option( 'breadcrumbs-enable' ),
			'home'      => nextjs_nullable( nextjs_yoast_option( 'breadcrumbs-home' ) ),
			'separator' => nextjs_nullable( html_entity_decode( (string) nextjs_yoast_option( 'breadcrumbs-sep' ) ) ),
		);

		$data['archives'] = array(
			'category' => array( 'noindex' => (bool) nextjs_yoast_option( 'noindex-tax-category' ) ),
			'post_tag' => array( 'noindex' => (bool) nextjs_yoast_option( 'noindex-tax-post_tag' ) ),
			'author'   => array(
				'noindex'  => (bool) nextjs_yoast_option( 'noindex-author-wpseo' ),
				'disabled' => (bool) nextjs_yoast_option( 'disable-author' ),
			),
		);
	} elseif ( 'rankmath' === $provider ) {
		$data['verification'] = array(
			'google'    => nextjs_verification_code( nextjs_rankmath_option( 'general', 'google_verify' ) ),
			'bing'      => nextjs_verification_code( nextjs_rankmath_option( 'general', 'bing_verify' ) ),
			'yandex'    => nextjs_verification_code( nextjs_rankmath_option( 'general', 'yandex_verify' ) ),
			'baidu'     => nextjs_verification_code( nextjs_rankmath_option( 'general', 'baidu_verify' ) ),
			'pinterest' => nextjs_verification_code( nextjs_rankmath_option( 'general', 'pinterest_verify' ) ),
		);

		$social = array();
		$fb     = nextjs_rankmath_option( 'titles', 'social_url_facebook' );
		if ( $fb ) {
			$social[] = $fb;
		}
		$twitter = nextjs_rankmath_option( 'titles', 'twitter_author_names' );
		if ( $twitter ) {
			$social[] = 'https://x.com/' . ltrim( $twitter, '@' );
		}
		foreach ( preg_split( '/\r\n|\r|\n/', (string) nextjs_rankmath_option( 'titles', 'social_additional_profiles', '' ) ) as $url ) {
			if ( trim( $url ) ) {
				$social[] = trim( $url );
			}
		}
		$data['social'] = array_values( array_unique( array_map( 'esc_url_raw', $social ) ) );

		$data['organization'] = array(
			'type' => 'person' === nextjs_rankmath_option( 'titles', 'knowledgegraph_type', 'company' ) ? 'Person' : 'Organization',
			'name' => nextjs_nullable( nextjs_rankmath_option( 'titles', 'knowledgegraph_name' ) ),
			'logo' => nextjs_nullable( nextjs_rankmath_option( 'titles', 'knowledgegraph_logo' ) ),
		);

		$data['breadcrumbs'] = array(
			'enabled'   => 'on' === nextjs_rankmath_option( 'general', 'breadcrumbs' ),
			'home'      => nextjs_nullable( nextjs_rankmath_option( 'general', 'breadcrumbs_home_label' ) ),
			'separator' => nextjs_nullable( html_entity_decode( (string) nextjs_rankmath_option( 'general', 'breadcrumbs_separator' ) ) ),
		);

		$robots_noindex = function ( $prefix ) {
			$custom = 'on' === nextjs_rankmath_option( 'titles', $prefix . '_custom_robots' );
			$robots = (array) nextjs_rankmath_option( 'titles', $prefix . '_robots', array() );
			return $custom && in_array( 'noindex', $robots, true );
		};
		$data['archives'] = array(
			'category' => array( 'noindex' => $robots_noindex( 'tax_category' ) ),
			'post_tag' => array( 'noindex' => $robots_noindex( 'tax_post_tag' ) ),
			'author'   => array(
				'noindex'  => $robots_noindex( 'author' ),
				'disabled' => 'on' === nextjs_rankmath_option( 'titles', 'disable_author_archives' ),
			),
		);
	}

	$data['verification'] = array_filter( $data['verification'] );

	return rest_ensure_response( $data );
}
