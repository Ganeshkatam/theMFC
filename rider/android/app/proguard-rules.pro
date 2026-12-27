# MFC Rider ProGuard / R8 rules for release APK and App Bundle builds

# Preserve Capacitor bridge annotations and JS interfaces
-keep class com.getcapacitor.** { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve Firebase Cloud Messaging service & callbacks
-keep class com.google.firebase.messaging.** { *; }
-keep class com.google.android.gms.tasks.** { *; }

# Keep readable stack traces for crash diagnostics
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
