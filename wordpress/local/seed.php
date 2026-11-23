<?php
// Dữ liệu mẫu cho WordPress local (chạy: wp eval-file seed.php). Chỉ dùng để test 365home.
if ( ! defined( 'ABSPATH' ) ) { exit; }

// Tác giả
$admin = get_user_by( 'login', 'admin' );
wp_update_user( array( 'ID' => $admin->ID, 'display_name' => 'Biên tập 365home', 'nickname' => 'Biên tập 365home', 'user_nicename' => 'bien-tap', 'description' => 'Đội biên tập nội dung nhà ở của 365home.' ) );

// Chuyên mục & thẻ
$cats = array();
foreach ( array( 'nha-dep' => 'Nhà đẹp', 'phong-thuy' => 'Phong thuỷ', 'noi-that' => 'Nội thất' ) as $slug => $name ) {
	$t = term_exists( $slug, 'category' );
	$cats[ $slug ] = $t ? (int) $t['term_id'] : (int) wp_insert_term( $name, 'category', array( 'slug' => $slug, 'description' => "Bài viết về $name." ) )['term_id'];
}
wp_delete_post( 1, true ); // bài "Chào mọi người"

// Ảnh đại diện tạo bằng GD
function seed_image( $title, $color ) {
	$im = imagecreatetruecolor( 1200, 630 );
	imagefill( $im, 0, 0, imagecolorallocate( $im, ...$color ) );
	imagestring( $im, 5, 40, 300, $title, imagecolorallocate( $im, 255, 255, 255 ) );
	ob_start(); imagepng( $im ); $png = ob_get_clean();
	$up = wp_upload_bits( sanitize_title( $title ) . '.png', null, $png );
	$id = wp_insert_attachment( array( 'post_mime_type' => 'image/png', 'post_title' => $title, 'post_status' => 'inherit' ), $up['file'] );
	require_once ABSPATH . 'wp-admin/includes/image.php';
	wp_update_attachment_metadata( $id, wp_generate_attachment_metadata( $id, $up['file'] ) );
	return $id;
}

$topics = array(
	array( 'Cách bố trí phòng khách nhỏ cho căn hộ chung cư', 'nha-dep', array( 'phòng khách', 'căn hộ' ), 'bố trí phòng khách nhỏ' ),
	array( 'Màu sơn hợp phong thuỷ cho người mệnh Kim', 'phong-thuy', array( 'màu sơn' ), 'màu sơn mệnh Kim' ),
	array( 'Xu hướng nội thất tối giản năm 2026', 'noi-that', array( 'xu hướng 2026', 'tối giản' ), 'nội thất tối giản' ),
	array( '7 mẫu nhà phố 2 tầng đẹp, chi phí hợp lý', 'nha-dep', array( 'nhà phố' ), 'mẫu nhà phố 2 tầng' ),
	array( 'Hướng đặt bàn thờ trong nhà ống', 'phong-thuy', array( 'bàn thờ' ), '' ),
	array( 'Chọn sofa cho phòng khách: chất liệu và kích thước', 'noi-that', array( 'phòng khách', 'sofa' ), 'chọn sofa phòng khách' ),
	array( 'Thiết kế bếp chữ L cho nhà diện tích nhỏ', 'noi-that', array( 'nhà bếp' ), 'bếp chữ L' ),
	array( 'Cây xanh trong nhà: 10 loại dễ chăm sóc', 'nha-dep', array( 'cây xanh' ), 'cây xanh trong nhà' ),
	array( 'Kinh nghiệm nhận bàn giao căn hộ chung cư', 'nha-dep', array( 'căn hộ' ), 'nhận bàn giao căn hộ' ),
	array( 'Gương phong thuỷ: đặt sao cho đúng', 'phong-thuy', array( 'gương' ), 'gương phong thuỷ' ),
	array( 'Ánh sáng tự nhiên cho phòng ngủ', 'noi-that', array( 'phòng ngủ' ), 'ánh sáng phòng ngủ' ),
	array( 'Bài nội bộ: quy trình biên tập (không index)', 'nha-dep', array(), '' ),
);
$colors = array( array( 16, 122, 87 ), array( 180, 90, 40 ), array( 40, 70, 160 ) );

foreach ( $topics as $i => $t ) {
	list( $title, $cat, $tags, $focus ) = $t;
	$content  = "<p>$title là chủ đề được nhiều gia đình quan tâm. Bài viết tổng hợp kinh nghiệm thực tế từ đội ngũ 365home.</p>\n";
	$content .= "<h2>Những điều cần biết</h2>\n<p>" . str_repeat( 'Nội dung chi tiết giúp bạn ra quyết định đúng khi chuẩn bị không gian sống. ', 25 ) . "</p>\n";
	$content .= "<h3>Lưu ý quan trọng</h3>\n<p>Xem thêm <a href=\"" . home_url( '/blog/cach-bo-tri-phong-khach-nho-cho-can-ho-chung-cu/' ) . "\">cách bố trí phòng khách nhỏ</a>.</p>\n";
	$content .= "<h2>Gợi ý thực hiện</h2>\n<p>" . str_repeat( 'Các bước thực hiện cụ thể, dễ áp dụng cho nhà phố và căn hộ. ', 20 ) . "</p>\n";
	$content .= "<h2>Kết luận</h2>\n<p>Chúc bạn có không gian sống như ý.</p>";
	if ( 2 === $i ) {
		$content .= "\n<p><img src=\"" . home_url( '/wp-content/uploads/khong-co-alt.png' ) . "\"></p>"; // ảnh thiếu alt
	}

	$id = wp_insert_post( array(
		'post_title'    => $title,
		'post_content'  => $content,
		'post_excerpt'  => 0 === $i % 3 ? "Hướng dẫn: $title." : '',
		'post_status'   => 'publish',
		'post_author'   => $admin->ID,
		'post_category' => array( $cats[ $cat ] ),
		'tags_input'    => $tags,
		'post_date'     => gmdate( 'Y-m-d H:i:s', time() - ( 12 - $i ) * DAY_IN_SECONDS ),
	) );

	if ( 4 !== $i ) { // một bài không có ảnh đại diện
		$img = seed_image( $title, $colors[ $i % 3 ] );
		update_post_meta( $img, '_wp_attachment_image_alt', 0 === $i % 2 ? $title : '' );
		set_post_thumbnail( $id, $img );
	}
	if ( $focus ) {
		update_post_meta( $id, '_yoast_wpseo_focuskw', $focus );
	}
	if ( 0 === $i % 2 ) {
		update_post_meta( $id, '_yoast_wpseo_metadesc', "$title — kinh nghiệm thực tế, chi phí và lưu ý từ chuyên gia 365home giúp bạn chọn phương án phù hợp nhất." );
	}
	if ( 0 === $i ) {
		update_post_meta( $id, '_yoast_wpseo_title', '%%title%% (Cập nhật 2026) %%sep%% %%sitename%%' );
		wp_set_post_categories( $id, array( $cats['nha-dep'], $cats['noi-that'] ) );
		update_post_meta( $id, '_yoast_wpseo_primary_category', $cats['noi-that'] );
	}
	if ( 11 === $i ) {
		update_post_meta( $id, '_yoast_wpseo_meta-robots-noindex', '1' );
	}
}

// Đổi slug một bài đã đăng → WordPress lưu _wp_old_slug
$p = get_page_by_path( 'guong-phong-thuy-dat-sao-cho-dung', OBJECT, 'post' );
if ( $p ) {
	wp_update_post( array( 'ID' => $p->ID, 'post_name' => 'cach-dat-guong-phong-thuy' ) );
}

// Thiết lập SEO (Yoast)
WPSEO_Options::set( 'googleverify', 'google-test-code-365home' );
WPSEO_Options::set( 'msverify', 'BING365HOMETEST' );
WPSEO_Options::set( 'company_or_person', 'company' );
WPSEO_Options::set( 'company_name', '365home' );
WPSEO_Options::set( 'facebook_site', 'https://www.facebook.com/365home' );
WPSEO_Options::set( 'twitter_site', '365home' );
WPSEO_Options::set( 'breadcrumbs-home', 'Trang chủ' );
WPSEO_Options::set( 'noindex-tax-post_tag', true );

echo "Seeded " . count( $topics ) . " posts\n";
