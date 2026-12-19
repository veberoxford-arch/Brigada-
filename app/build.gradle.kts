plugins {
    id("com.android.application")
}

// Release signing comes from environment variables or ~/.gradle/gradle.properties,
// never from files in the repository. See README.md, section "Подпись".
fun secret(name: String): String? =
    System.getenv(name) ?: (project.findProperty(name) as String?)

android {
    namespace = "com.denysblinov.brigady"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.denysblinov.brigady"
        minSdk = 24
        targetSdk = 36
        versionCode = 4
        versionName = "2.2.0"
    }

    signingConfigs {
        create("release") {
            val ks = secret("BRIGADY_KEYSTORE")
            if (ks != null) {
                storeFile = file(ks)
                storePassword = secret("BRIGADY_KEYSTORE_PASSWORD")
                keyAlias = secret("BRIGADY_KEY_ALIAS")
                keyPassword = secret("BRIGADY_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (secret("BRIGADY_KEYSTORE") != null) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    // The web app in ../web is the single source of the interface.
    sourceSets {
        getByName("main") {
            assets.srcDir("../web")
        }
    }
}

dependencies {
    implementation("androidx.activity:activity:1.10.1")
    implementation("androidx.core:core:1.16.0")
    implementation("androidx.webkit:webkit:1.14.0")
}
