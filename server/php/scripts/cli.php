<?php
// Shared loader for command-line scripts. Refuses to run over HTTP so these
// scripts are safe even if the server/php folder is web-accessible.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

foreach (['lib', 'models'] as $dir) {
    foreach (glob(__DIR__ . "/../$dir/*.php") as $file) {
        require_once $file;
    }
}

function argValue($name, $default = null)
{
    global $argv;
    foreach ($argv as $i => $arg) {
        if ($arg === "--$name" && isset($argv[$i + 1])) {
            return $argv[$i + 1];
        }
        if (strpos($arg, "--$name=") === 0) {
            return substr($arg, strlen($name) + 3);
        }
    }
    return $default;
}

function hasFlag($name)
{
    global $argv;
    return in_array("--$name", $argv, true);
}
