package com.spotslop.daily;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import org.json.JSONObject;
import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;

final class GameApi {
    private byte[] read(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int size;
        while ((size = input.read(buffer)) != -1) {
            if (output.size() + size > 12 * 1024 * 1024) throw new IOException("Game resource too large");
            output.write(buffer, 0, size);
        }
        return output.toByteArray();
    }
    private HttpURLConnection connect(String path) throws Exception {
        // The API returns relative image paths. Never send attempt URLs to another host.
        if (!path.startsWith("/api/") || path.startsWith("//")) throw new IOException("Invalid game resource");
        HttpURLConnection connection = (HttpURLConnection) URI.create(BuildConfig.GAME_ORIGIN + path).toURL().openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(20000);
        connection.setInstanceFollowRedirects(false);
        return connection;
    }

    JSONObject post(String path, JSONObject body) throws Exception {
        HttpURLConnection connection = connect(path);
        try {
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            try (var output = connection.getOutputStream()) {
                output.write(body.toString().getBytes(StandardCharsets.UTF_8));
            }
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) throw new IOException("The game server could not save or load this puzzle (" + status + "). Please retry.");
            try (InputStream input = connection.getInputStream()) {
                return new JSONObject(new String(read(input), StandardCharsets.UTF_8));
            }
        } finally { connection.disconnect(); }
    }

    Bitmap image(String path) throws Exception {
        HttpURLConnection connection = connect(path);
        try {
            if (connection.getResponseCode() != 200) throw new IOException("Photo unavailable");
            byte[] bytes;
            try (InputStream input = connection.getInputStream()) { bytes = read(input); }
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inSampleSize = 1;
            while (Math.max(bounds.outWidth, bounds.outHeight) / options.inSampleSize > 2048) options.inSampleSize *= 2;
            Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
            if (bitmap == null) throw new IOException("Photo could not be opened");
            return bitmap;
        } finally { connection.disconnect(); }
    }
}
