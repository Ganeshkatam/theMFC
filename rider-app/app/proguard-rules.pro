# Keep Firebase Messaging & OkHttp internals cleanly for R8 release builds
-keep class com.google.firebase.messaging.** { *; }
-keep class com.google.android.gms.tasks.** { *; }
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
-dontwarn okhttp3.**
-dontwarn okio.**
