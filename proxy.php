<?php
/*
 * Инспектор сайта ОО — PHP proxy для обычного хостинга.
 * Нужен для публикации сайта без Node.js, bat-файлов и Cloudflare Worker.
 * Разместите proxy.php рядом с index.html, а в config.js укажите PROXY_ENDPOINT: 'proxy.php'.
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept');
header('X-Robots-Tag: noindex');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function json_response($statusCode, $payload) {
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$rawUrl = isset($_GET['url']) ? trim($_GET['url']) : '';

if ($rawUrl === '') {
    json_response(400, array(
        'ok' => false,
        'error' => 'Не передан параметр url.'
    ));
}

if (!filter_var($rawUrl, FILTER_VALIDATE_URL)) {
    json_response(400, array(
        'ok' => false,
        'error' => 'Некорректный URL.'
    ));
}

$parts = parse_url($rawUrl);
$scheme = isset($parts['scheme']) ? strtolower($parts['scheme']) : '';
$host = isset($parts['host']) ? strtolower($parts['host']) : '';

if (!in_array($scheme, array('http', 'https'), true)) {
    json_response(400, array(
        'ok' => false,
        'error' => 'Разрешены только http и https ссылки.'
    ));
}

if ($host === '' || $host === 'localhost' || $host === '127.0.0.1' || $host === '::1') {
    json_response(400, array(
        'ok' => false,
        'error' => 'Локальные адреса через публичный proxy запрещены.'
    ));
}

$timeout = 25;
$maxBytes = 4 * 1024 * 1024;
$userAgent = 'Mozilla/5.0 EduInspectorOO/1.0 (+educational-site-audit)';

$html = '';
$status = 0;
$finalUrl = $rawUrl;
$error = '';

if (function_exists('curl_init')) {
    $ch = curl_init($rawUrl);
    curl_setopt_array($ch, array(
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 5,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_USERAGENT => $userAgent,
        CURLOPT_ENCODING => '',
        CURLOPT_HTTPHEADER => array(
            'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language: ru-RU,ru;q=0.9,en;q=0.7'
        )
    ));

    $html = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $finalUrl = curl_getinfo($ch, CURLINFO_EFFECTIVE_URL) ?: $rawUrl;

    if ($html === false) {
        $error = curl_error($ch);
        $html = '';
    }

    curl_close($ch);
} else {
    $context = stream_context_create(array(
        'http' => array(
            'method' => 'GET',
            'timeout' => $timeout,
            'header' => "User-Agent: {$userAgent}\r\nAccept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8\r\nAccept-Language: ru-RU,ru;q=0.9,en;q=0.7\r\n"
        ),
        'ssl' => array(
            'verify_peer' => true,
            'verify_peer_name' => true
        )
    ));

    $html = @file_get_contents($rawUrl, false, $context, 0, $maxBytes);
    if ($html === false) {
        $error = 'file_get_contents не смог получить страницу. На хостинге может быть выключен исходящий доступ.';
        $html = '';
    }

    if (isset($http_response_header) && is_array($http_response_header)) {
        foreach ($http_response_header as $headerLine) {
            if (preg_match('/^HTTP\/\S+\s+(\d+)/i', $headerLine, $matches)) {
                $status = (int) $matches[1];
            }
        }
    }
}

if ($html === '') {
    json_response(502, array(
        'ok' => false,
        'url' => $rawUrl,
        'status' => $status,
        'error' => $error !== '' ? $error : 'Пустой ответ от сайта.'
    ));
}

if (strlen($html) > $maxBytes) {
    $html = substr($html, 0, $maxBytes);
}

json_response(200, array(
    'ok' => $status >= 200 && $status < 400,
    'url' => $rawUrl,
    'finalUrl' => $finalUrl,
    'status' => $status,
    'html' => $html
));
