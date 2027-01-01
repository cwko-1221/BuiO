package com.buioplatform.learning;

import android.content.Context;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Two private files for web/practice.js, as BuiOPracticeStore in BuiONative.swift. Not in the device's backup. */
final class PracticeStore {
    private PracticeStore() {}

    static void answer(Context context, JSONObject wanted, WebView view) {
        String name = wanted.optString("name");
        if (!name.equals("lists") && !name.equals("results")) return;
        File file = new File(context.getNoBackupFilesDir(), "offline-" + name + ".json");
        // Every message gets an answer: a full disk must not look like saved work.
        String answer = "null";
        if (wanted.optString("store").equals("write")) answer = write(file, wanted.optString("text").getBytes(StandardCharsets.UTF_8)) ? "true" : "false";
        if (wanted.optString("store").equals("read")) {
            // As a JSON string, so that nothing in the file can be read as code. Null when it is there but cannot be read.
            String text = file.exists() ? read(file) : "";
            if (text != null) answer = JSONObject.quote(text);
        }
        view.evaluateJavascript("window.BuiOStored?.(" + wanted.optInt("id") + "," + answer + ")", null);
    }

    /** True when the file is as the page wants it, on the disk. */
    private static boolean write(File file, byte[] text) {
        if (text.length > 4_000_000) return false;
        if (text.length == 0) return !file.exists() || file.delete();
        File next = new File(file.getPath() + ".new");
        try (FileOutputStream output = new FileOutputStream(next)) {
            output.write(text);
            output.getFD().sync();
        } catch (IOException error) {
            next.delete();
            return false;
        }
        if (next.renameTo(file)) return true;
        next.delete();
        return false;
    }

    private static String read(File file) {
        try (InputStream input = new FileInputStream(file); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] part = new byte[16384];
            for (int count = input.read(part); count != -1; count = input.read(part)) output.write(part, 0, count);
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException error) {
            return null;
        }
    }
}
