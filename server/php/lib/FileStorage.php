<?php
namespace App\Framework;

class FileStorage
{
    public static function readJson($path)
    {
        if (!file_exists($path)) {
            return [];
        }

        $contents = file_get_contents($path);
        $data = json_decode($contents, true);
        return is_array($data) ? $data : [];
    }

    public static function writeJson($path, array $data)
    {
        $directory = dirname($path);
        if (!is_dir($directory)) {
            mkdir($directory, 0777, true);
        }

        $file = fopen($path, 'c+');
        if (!$file) {
            return false;
        }

        if (!flock($file, LOCK_EX)) {
            fclose($file);
            return false;
        }

        ftruncate($file, 0);
        rewind($file);
        fwrite($file, json_encode($data, JSON_PRETTY_PRINT));
        fflush($file);
        flock($file, LOCK_UN);
        fclose($file);

        return true;
    }
}
