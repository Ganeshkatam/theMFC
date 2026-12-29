# Keep Firebase Messaging, OkHttp & map tile internals cleanly for R8 release builds
-keep class com.google.firebase.messaging.** { *; }
-keep class com.google.android.gms.tasks.** { *; }
-keep class org.osmdroid.** { *; }
-dontwarn org.osmdroid.**
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
-dontwarn okhttp3.**
-dontwarn okio.**
