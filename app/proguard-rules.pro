# Methods called from JavaScript must keep their names.
-keepattributes JavascriptInterface
-keepclassmembers class com.denysblinov.brigady.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
