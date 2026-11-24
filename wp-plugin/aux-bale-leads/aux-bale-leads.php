<?php
/**
 * Plugin Name: AUX Bale Leads
 * Description: شماره تماس و تصویر طرحی که مشتری در «محاسبه قیمت» ذخیره می‌کند، فرم درخواست قیمت، فرم درخواست مشاوره و فرم شکایت از مجریان را به بازوی بله می‌فرستد و در پیشخوان نگه می‌دارد.
 * Version: 1.3.0
 * Author: Mehrana
 * Requires at least: 5.8
 * Requires PHP: 7.4
 * Text Domain: aux-bale-leads
 */

if (!defined('ABSPATH')) {
	exit;
}

define('AUXBL_OPT', 'auxbl_settings');
define('AUXBL_API', 'https://tapi.bale.ai/bot');

/* ---------------------------------------------------------------------------
 * Settings
 * ------------------------------------------------------------------------- */

function auxbl_opts() {
	return wp_parse_args(get_option(AUXBL_OPT, array()), array('token' => '', 'chat_ids' => ''));
}

function auxbl_chat_ids() {
	$ids = array_filter(array_map('trim', explode(',', auxbl_opts()['chat_ids'])));
	return array_values(array_filter($ids, function ($id) {
		return (bool) preg_match('/^@?[A-Za-z0-9_\-]+$/', $id);
	}));
}

add_action('admin_init', function () {
	register_setting('auxbl', AUXBL_OPT, array(
		'sanitize_callback' => function ($in) {
			$in = is_array($in) ? $in : array();
			return array(
				'token'    => sanitize_text_field($in['token'] ?? ''),
				'chat_ids' => sanitize_text_field($in['chat_ids'] ?? ''),
			);
		},
	));
});

add_action('admin_menu', function () {
	add_options_page('بازوی بله', 'بازوی بله', 'manage_options', 'aux-bale', 'auxbl_settings_page');
});

function auxbl_settings_page() {
	if (!current_user_can('manage_options')) {
		return;
	}
	$o      = auxbl_opts();
	$notice = get_transient('auxbl_notice_' . get_current_user_id());
	delete_transient('auxbl_notice_' . get_current_user_id());
	?>
	<div class="wrap" dir="rtl">
		<h1>بازوی بله</h1>
		<?php if ($notice) : ?>
			<div class="notice notice-info"><p><?php echo wp_kses_post($notice); ?></p></div>
		<?php endif; ?>
		<form method="post" action="options.php">
			<?php settings_fields('auxbl'); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="auxbl-token">توکن بازو</label></th>
					<td><input id="auxbl-token" type="password" class="regular-text ltr" name="<?php echo esc_attr(AUXBL_OPT); ?>[token]" value="<?php echo esc_attr($o['token']); ?>" autocomplete="off" />
						<p class="description">از بازوی پدر (@botfather) در بله، مثل 123456789:abc…</p></td>
				</tr>
				<tr>
					<th scope="row"><label for="auxbl-chats">شناسه گفتگو</label></th>
					<td><input id="auxbl-chats" type="text" class="regular-text ltr" name="<?php echo esc_attr(AUXBL_OPT); ?>[chat_ids]" value="<?php echo esc_attr($o['chat_ids']); ?>" />
						<p class="description">یک یا چند شناسه، با کاما جدا. برای پیدا کردن: به بازو در بله پیام بدهید، بعد دکمهٔ «پیدا کردن شناسه گفتگو» را بزنید.</p></td>
				</tr>
			</table>
			<?php submit_button('ذخیره'); ?>
		</form>
		<form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" style="display:inline-block;margin-left:8px">
			<?php wp_nonce_field('auxbl_tool'); ?>
			<input type="hidden" name="action" value="auxbl_find_chats" />
			<?php submit_button('پیدا کردن شناسه گفتگو', 'secondary', 'submit', false); ?>
		</form>
		<form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" style="display:inline-block">
			<?php wp_nonce_field('auxbl_tool'); ?>
			<input type="hidden" name="action" value="auxbl_test" />
			<?php submit_button('ارسال پیام آزمایشی', 'secondary', 'submit', false); ?>
		</form>
		<p class="description" style="margin-top:16px">مسیر دریافت: <code class="ltr"><?php echo esc_html(rest_url('aux-bale/v1/lead')); ?></code></p>
	</div>
	<?php
}

function auxbl_back($message) {
	set_transient('auxbl_notice_' . get_current_user_id(), $message, 60);
	wp_safe_redirect(admin_url('options-general.php?page=aux-bale'));
	exit;
}

add_action('admin_post_auxbl_find_chats', function () {
	if (!current_user_can('manage_options') || !check_admin_referer('auxbl_tool')) {
		wp_die('forbidden');
	}
	$token = auxbl_opts()['token'];
	if (!$token) {
		auxbl_back('اول توکن را ذخیره کنید.');
	}
	$r = wp_remote_get(AUXBL_API . $token . '/getUpdates', array('timeout' => 20));
	if (is_wp_error($r)) {
		auxbl_back('خطا در اتصال به بله: ' . esc_html($r->get_error_message()));
	}
	$body = json_decode(wp_remote_retrieve_body($r), true);
	if (empty($body['ok'])) {
		auxbl_back('بله پاسخ داد: ' . esc_html($body['description'] ?? 'نامعتبر'));
	}
	$rows = array();
	foreach ((array) ($body['result'] ?? array()) as $u) {
		$m = $u['message'] ?? $u['edited_message'] ?? $u['channel_post'] ?? null;
		if (!$m || empty($m['chat']['id'])) {
			continue;
		}
		$c    = $m['chat'];
		$name = $c['title'] ?? trim(($c['first_name'] ?? '') . ' ' . ($c['last_name'] ?? ''));
		$rows[(string) $c['id']] = '<code>' . esc_html($c['id']) . '</code> — ' . esc_html($name) . (isset($c['username']) ? ' @' . esc_html($c['username']) : '');
	}
	auxbl_back($rows ? 'شناسه‌ها:<br>' . implode('<br>', $rows) : 'پیامی پیدا نشد. در بله به بازو /start بفرستید و دوباره امتحان کنید (بله آپدیت‌ها را ۲۴ ساعت نگه می‌دارد).');
});

add_action('admin_post_auxbl_test', function () {
	if (!current_user_can('manage_options') || !check_admin_referer('auxbl_tool')) {
		wp_die('forbidden');
	}
	$res = auxbl_send('✅ پیام آزمایشی از سایت ' . wp_parse_url(home_url(), PHP_URL_HOST), null);
	auxbl_back($res['sent'] ? 'پیام آزمایشی فرستاده شد.' : 'ارسال نشد: ' . esc_html(implode(' | ', $res['errors'])));
});

/* ---------------------------------------------------------------------------
 * Leads (private post type, visible in the dashboard)
 * ------------------------------------------------------------------------- */

add_action('init', function () {
	register_post_type('aux_lead', array(
		'label'           => 'درخواست‌های بله',
		'labels'          => array('name' => 'درخواست‌های بله', 'singular_name' => 'درخواست', 'menu_name' => 'درخواست‌های بله'),
		'public'          => false,
		'show_ui'         => true,
		'show_in_menu'    => true,
		'menu_icon'       => 'dashicons-format-image',
		'supports'        => array('title', 'editor'),
		'capability_type' => 'post',
		'capabilities'    => array('create_posts' => 'do_not_allow'),
		'map_meta_cap'    => true,
	));
});

add_filter('manage_aux_lead_posts_columns', function ($cols) {
	return array(
		'cb'           => $cols['cb'] ?? '',
		'title'        => 'شماره تماس',
		'auxbl_kind'   => 'فرم',
		'auxbl_image'  => 'تصویر',
		'auxbl_sent'   => 'بله',
		'date'         => 'تاریخ',
	);
});

add_action('manage_aux_lead_posts_custom_column', function ($col, $id) {
	if ($col === 'auxbl_kind') {
		$designer = get_post_meta($id, '_auxbl_designer', true);
		$kind = get_post_meta($id, '_auxbl_kind', true);
		echo $kind === 'complaint' ? esc_html('شکایت از مجری: ' . $designer) : ($kind === 'quote' ? 'فرم درخواست قیمت' : ($kind === 'consult' ? 'درخواست مشاوره' : 'دانلود تصویر طرح'));
	}
	if ($col === 'auxbl_image') {
		$url = get_post_meta($id, '_auxbl_image', true);
		if ($url) {
			echo '<a href="' . esc_url($url) . '" target="_blank" rel="noopener"><img src="' . esc_url($url) . '" style="width:96px;height:auto;border-radius:6px" alt="" /></a>';
		}
	}
	if ($col === 'auxbl_sent') {
		echo get_post_meta($id, '_auxbl_sent', true) ? '✅' : '—';
	}
}, 10, 2);

/* ---------------------------------------------------------------------------
 * REST route: POST /wp-json/aux-bale/v1/lead
 * ------------------------------------------------------------------------- */

add_action('rest_api_init', function () {
	register_rest_route('aux-bale/v1', '/lead', array(
		'methods'             => 'POST',
		'permission_callback' => '__return_true',
		'callback'            => 'auxbl_lead',
	));
	register_rest_route('aux-bale/v1', '/complaint', array(
		'methods'             => 'POST',
		'permission_callback' => '__return_true',
		'callback'            => 'auxbl_complaint',
	));
});

/** At most 6 requests per form and IP every 10 minutes. */
function auxbl_rate_ok($form) {
	$ip  = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
	$key = 'auxbl_rl_' . ($form === 'lead' ? '' : $form . '_') . md5($ip);
	$n   = (int) get_transient($key);
	if ($n >= 6) {
		return false;
	}
	set_transient($key, $n + 1, 10 * MINUTE_IN_SECONDS);
	return true;
}

/** Any Iranian phone number, mobile or landline with its area code → 0 + 10 digits; '' otherwise. */
function auxbl_any_phone($raw) {
	$raw = str_replace(array('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'), array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), (string) $raw);
	$raw = str_replace(array('٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'), array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), $raw);
	$d   = preg_replace('/\D+/', '', $raw);
	if (strpos($d, '0098') === 0) {
		$d = '0' . substr($d, 4);
	} elseif (strpos($d, '98') === 0 && strlen($d) === 12) {
		$d = '0' . substr($d, 2);
	} elseif (strlen($d) === 10 && $d[0] !== '0') {
		$d = '0' . $d;
	}
	return preg_match('/^0[1-9]\d{9}$/', $d) ? $d : '';
}

/** Complaint form about a designer (/branch-complaint/): checks every field, keeps it in the dashboard, sends it to Bale. */
function auxbl_complaint(WP_REST_Request $req) {
	$p = $req->get_json_params();
	if (!is_array($p)) {
		$p = $req->get_params();
	}
	if (!empty($p['website'])) { // honeypot
		return new WP_REST_Response(array('ok' => true), 200);
	}
	$c = array(
		'name'          => mb_substr(sanitize_text_field($p['name'] ?? ''), 0, 60),
		'phone'         => auxbl_any_phone($p['phone'] ?? ''),
		'email'         => sanitize_email($p['email'] ?? ''),
		'designer'      => mb_substr(sanitize_text_field($p['designer'] ?? ''), 0, 80),
		'designerPhone' => auxbl_any_phone($p['designerPhone'] ?? ''),
		'address'       => mb_substr(sanitize_text_field($p['address'] ?? ''), 0, 200),
		'text'          => mb_substr(sanitize_textarea_field($p['text'] ?? ''), 0, 2000),
	);
	$bad = array();
	// a name: letters, marks, spaces and the half-space only, at least 3 letters
	if (!preg_match('/^[\p{L}\p{M}\x{200C} ]+$/u', $c['name']) || preg_match_all('/\p{L}/u', $c['name']) < 3) {
		$bad[] = 'name';
	}
	if (!$c['phone']) {
		$bad[] = 'phone';
	}
	if (!empty($p['email']) && !is_email($c['email'])) {
		$bad[] = 'email';
	}
	if (mb_strlen($c['designer']) < 3) {
		$bad[] = 'designer';
	}
	if (!$c['designerPhone']) {
		$bad[] = 'designerPhone';
	}
	if (mb_strlen($c['address']) < 3) {
		$bad[] = 'address';
	}
	if (mb_strlen($c['text']) < 3) {
		$bad[] = 'text';
	}
	if ($bad) {
		return new WP_REST_Response(array('ok' => false, 'message' => 'invalid fields', 'fields' => $bad), 400);
	}
	if (!auxbl_rate_ok('complaint')) {
		return new WP_Error('auxbl_rate', 'too many requests', array('status' => 429));
	}

	$page  = esc_url_raw($p['page'] ?? '');
	$lines = array(
		'📣 شکایت از مجری',
		'🛠 مجری: ' . $c['designer'],
		'☎️ شماره تماس مجری: ' . $c['designerPhone'],
		'📍 آدرس پروژه: ' . $c['address'],
		'',
		'👤 ' . $c['name'],
		'📞 ' . $c['phone'],
	);
	if ($c['email']) {
		$lines[] = '✉️ ' . $c['email'];
	}
	array_push($lines, '', '📝 توضیحات:', $c['text'], '', '🕒 ' . wp_date('Y/m/d H:i'));
	if ($page) {
		$lines[] = $page;
	}
	$text = implode("\n", $lines);
	if (mb_strlen($text) > 4000) {
		$text = mb_substr($text, 0, 3999) . '…';
	}

	$post_id = wp_insert_post(array(
		'post_type'    => 'aux_lead',
		'post_status'  => 'private',
		'post_title'   => $c['phone'],
		'post_content' => $text,
	));
	if ($post_id && !is_wp_error($post_id)) {
		update_post_meta($post_id, '_auxbl_kind', 'complaint');
		update_post_meta($post_id, '_auxbl_phone', $c['phone']);
		update_post_meta($post_id, '_auxbl_designer', $c['designer']);
	}
	$res = auxbl_send($text, null);
	if ($post_id && !is_wp_error($post_id)) {
		update_post_meta($post_id, '_auxbl_sent', $res['sent'] ? 1 : 0);
		if (!$res['sent']) {
			update_post_meta($post_id, '_auxbl_error', implode(' | ', $res['errors']));
		}
	}
	return new WP_REST_Response(array('ok' => true, 'sent' => $res['sent']), 200);
}

/** Persian / Arabic digits, +98 / 0098 / 98 prefixes → 09XXXXXXXXX; Iranian mobile numbers only, '' otherwise. */
function auxbl_phone($raw) {
	$raw = (string) $raw;
	$raw = str_replace(array('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'), array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), $raw);
	$raw = str_replace(array('٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'), array('0', '1', '2', '3', '4', '5', '6', '7', '8', '9'), $raw);
	$d   = preg_replace('/\D+/', '', $raw);
	if (strpos($d, '0098') === 0) {
		$d = '0' . substr($d, 4);
	} elseif (strpos($d, '98') === 0 && strlen($d) === 12) {
		$d = '0' . substr($d, 2);
	} elseif (strlen($d) === 10 && $d[0] === '9') {
		$d = '0' . $d;
	}
	return preg_match('/^09\d{9}$/', $d) ? $d : '';
}

function auxbl_lead(WP_REST_Request $req) {
	$p = $req->get_json_params();
	if (!is_array($p)) {
		$p = $req->get_params();
	}
	if (!empty($p['website'])) { // honeypot: only bots fill the hidden field
		return new WP_REST_Response(array('ok' => true), 200);
	}
	$phone = auxbl_phone($p['phone'] ?? '');
	if (!$phone) {
		return new WP_Error('auxbl_phone', 'شماره موبایل معتبر نیست', array('status' => 400));
	}
	// kind 'quote' = the price request form («فرم درخواست قیمت»), 'consult' = the consultation form
	// («درخواست مشاوره», every page): both carry a name (letters only) and an optional note
	$kind  = in_array($p['kind'] ?? '', array('quote', 'consult'), true) ? $p['kind'] : 'save';
	$named = $kind !== 'save';
	$name  = $named ? mb_substr(sanitize_text_field($p['name'] ?? ''), 0, 60) : '';
	$note  = $named ? mb_substr(sanitize_text_field($p['note'] ?? ''), 0, 300) : '';
	if ($named && (!preg_match('/^[\p{L}\p{M}\x{200C} ]+$/u', $name) || preg_match_all('/\p{L}/u', $name) < 3)) {
		return new WP_REST_Response(array('ok' => false, 'message' => 'نام معتبر نیست', 'fields' => array('name')), 400);
	}

	// at most 6 leads per IP every 10 minutes
	$ip  = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
	$key = 'auxbl_rl_' . md5($ip);
	$n   = (int) get_transient($key);
	if ($n >= 6) {
		return new WP_Error('auxbl_rate', 'too many requests', array('status' => 429));
	}
	set_transient($key, $n + 1, 10 * MINUTE_IN_SECONDS);

	$lines = array();
	foreach (array_slice(is_array($p['items'] ?? null) ? $p['items'] : array(), 0, 20) as $it) {
		$k = mb_substr(sanitize_text_field($it['k'] ?? ''), 0, 60);
		$v = mb_substr(sanitize_text_field($it['v'] ?? ''), 0, 80);
		if ($k !== '' && $v !== '') {
			$lines[] = $k . ': ' . $v;
		}
	}
	$page = esc_url_raw($p['page'] ?? '');

	// the price the visitor saw after «محاسبه قیمت» (digits and separators only); '' = not calculated
	$price = trim((string) ($p['price'] ?? ''));
	if (!preg_match('/^[0-9۰-۹،,٬ ]{1,48}$/u', $price) || !preg_match('/[0-9۰-۹]/u', $price)) {
		$price = '';
	}
	$price_line = $kind === 'consult' ? '' : '💰 مبلغ حدودی: ' . ($price !== '' ? $price . ' تومان' : 'محاسبه نشده');

	// picture: base64 JPEG/PNG, real image, at most 5 MB
	$file = '';
	$url  = '';
	if (!empty($p['image']) && is_string($p['image']) && preg_match('#^data:image/(jpeg|png);base64,#', $p['image'], $m)) {
		$bin = base64_decode(substr($p['image'], strpos($p['image'], ',') + 1), true);
		if ($bin && strlen($bin) <= 5 * MB_IN_BYTES && @getimagesizefromstring($bin)) {
			$up  = wp_upload_dir();
			$dir = trailingslashit($up['basedir']) . 'aux-leads';
			wp_mkdir_p($dir);
			if (!file_exists($dir . '/index.php')) {
				file_put_contents($dir . '/index.php', '<?php // Silence is golden.');
			}
			$fname = gmdate('Ymd-His') . '-' . wp_generate_password(8, false) . ($m[1] === 'png' ? '.png' : '.jpg');
			if (file_put_contents($dir . '/' . $fname, $bin)) {
				$file = $dir . '/' . $fname;
				$url  = trailingslashit($up['baseurl']) . 'aux-leads/' . $fname;
			}
		}
	}

	$when    = wp_date('Y/m/d H:i');
	// the title says which one it is: the price request form, the consultation form, or a downloaded design picture
	$titles  = array(
		'quote'   => '📋 فرم درخواست قیمت — مشتری فرم را پر کرده است',
		'consult' => '💬 درخواست مشاوره — مشتری فرم مشاوره را پر کرده است',
		'save'    => '⬇️ دانلود تصویر طرح — مشتری تصویر را ذخیره کرده است',
	);
	$head    = $titles[$kind] . ($name !== '' ? "\n👤 " . $name : '');
	$caption = $head . "\n📞 " . $phone . ($price_line !== '' ? "\n" . $price_line : '') . ($note !== '' ? "\n📝 " . $note : '') . ($lines ? "\n\n" . implode("\n", $lines) : '') . "\n\n🕒 " . $when . ($page ? "\n" . $page : '');
	if (mb_strlen($caption) > 1000) {
		$caption = mb_substr($caption, 0, 999) . '…';
	}

	$post_id = wp_insert_post(array(
		'post_type'    => 'aux_lead',
		'post_status'  => 'private',
		'post_title'   => $phone,
		'post_content' => ($name !== '' ? $name . "\n" : '') . ($price_line !== '' ? $price_line . "\n" : '') . ($note !== '' ? $note . "\n" : '') . implode("\n", $lines) . ($page ? "\n" . $page : ''),
	));
	if ($post_id && !is_wp_error($post_id)) {
		update_post_meta($post_id, '_auxbl_phone', $phone);
		update_post_meta($post_id, '_auxbl_kind', $kind);
		if ($url) {
			update_post_meta($post_id, '_auxbl_image', esc_url_raw($url));
		}
	}

	$res = auxbl_send($caption, $file ?: null);
	if ($post_id && !is_wp_error($post_id)) {
		update_post_meta($post_id, '_auxbl_sent', $res['sent'] ? 1 : 0);
		if (!$res['sent']) {
			update_post_meta($post_id, '_auxbl_error', implode(' | ', $res['errors']));
		}
	}
	return new WP_REST_Response(array('ok' => true, 'sent' => $res['sent']), 200);
}

/* ---------------------------------------------------------------------------
 * Sending to Bale (sendPhoto as multipart upload, sendMessage as fallback)
 * ------------------------------------------------------------------------- */

function auxbl_send($text, $file) {
	$token = auxbl_opts()['token'];
	$chats = auxbl_chat_ids();
	if (!$token || !$chats) {
		return array('sent' => false, 'errors' => array('not configured'));
	}
	$ok     = 0;
	$errors = array();
	foreach ($chats as $chat) {
		$body = null;
		if ($file && is_readable($file)) {
			$boundary = 'auxbl' . wp_generate_password(20, false);
			$payload  = '';
			foreach (array('chat_id' => $chat, 'caption' => $text) as $k => $v) {
				$payload .= "--{$boundary}\r\nContent-Disposition: form-data; name=\"{$k}\"\r\n\r\n{$v}\r\n";
			}
			$mime     = substr($file, -4) === '.png' ? 'image/png' : 'image/jpeg';
			$payload .= "--{$boundary}\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"" . basename($file) . "\"\r\nContent-Type: {$mime}\r\n\r\n" . file_get_contents($file) . "\r\n--{$boundary}--\r\n";
			$r        = wp_remote_post(AUXBL_API . $token . '/sendPhoto', array(
				'timeout' => 25,
				'headers' => array('Content-Type' => 'multipart/form-data; boundary=' . $boundary),
				'body'    => $payload,
			));
			$body = is_wp_error($r) ? array('ok' => false, 'description' => $r->get_error_message()) : json_decode(wp_remote_retrieve_body($r), true);
		}
		if (empty($body['ok'])) {
			$r    = wp_remote_post(AUXBL_API . $token . '/sendMessage', array(
				'timeout' => 20,
				'headers' => array('Content-Type' => 'application/json'),
				'body'    => wp_json_encode(array('chat_id' => $chat, 'text' => $text)),
			));
			$body = is_wp_error($r) ? array('ok' => false, 'description' => $r->get_error_message()) : json_decode(wp_remote_retrieve_body($r), true);
		}
		if (!empty($body['ok'])) {
			$ok++;
		} else {
			$errors[] = $chat . ': ' . ($body['description'] ?? 'error');
		}
	}
	return array('sent' => $ok > 0, 'errors' => $errors);
}
