package com.denysblinov.brigady;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;

/**
 * The app passcode. Only a salted, many-times-hashed value is kept, in private preferences
 * that are not part of any backup. It locks the screen; it does not encrypt the data file.
 */
final class PinStore {
    private static final String PREFS = "lock";
    private static final int ROUNDS = 20_000;

    private PinStore() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean has(Context c) {
        return prefs(c).contains("hash");
    }

    static void set(Context c, String pin) {
        if (pin == null || !pin.matches("\\d{4,8}")) return;
        byte[] salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        prefs(c).edit()
                .putString("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
                .putString("hash", Base64.encodeToString(hash(salt, pin), Base64.NO_WRAP))
                .apply();
    }

    static boolean check(Context c, String pin) {
        SharedPreferences p = prefs(c);
        String s = p.getString("salt", null), h = p.getString("hash", null);
        if (s == null || h == null || pin == null) return false;
        byte[] salt = Base64.decode(s, Base64.NO_WRAP);
        return MessageDigest.isEqual(Base64.decode(h, Base64.NO_WRAP), hash(salt, pin));
    }

    static void clear(Context c) {
        prefs(c).edit().clear().apply();
    }

    private static byte[] hash(byte[] salt, String pin) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] pinBytes = pin.getBytes(StandardCharsets.UTF_8);
            md.update(salt);
            md.update(pinBytes);
            byte[] out = md.digest();
            for (int i = 0; i < ROUNDS; i++) {
                md.update(out);
                md.update(salt);
                out = md.digest();
            }
            return out;
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
