package com.faolla.app;

import static org.junit.Assert.assertEquals;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Checks the installed target package, including the selected distribution. */
@RunWith(AndroidJUnit4.class)
public class FaollaPackageInvariantTest {
    private PackageInfo targetPackage() throws PackageManager.NameNotFoundException {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("com.faolla.app", context.getPackageName());
        assertEquals(BuildConfig.APPLICATION_ID, context.getPackageName());
        return context.getPackageManager().getPackageInfo(
            context.getPackageName(), PackageManager.GET_PERMISSIONS);
    }

    @Test
    public void installedPackageAndVersionMatchTargetBuild() throws Exception {
        PackageInfo target = targetPackage();
        long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? target.getLongVersionCode() : target.versionCode;
        assertEquals((long) BuildConfig.VERSION_CODE, versionCode);
        assertEquals(BuildConfig.VERSION_NAME, target.versionName);
    }

    @Test
    public void installerPermissionMatchesDistribution() throws Exception {
        String[] permissions = targetPackage().requestedPermissions;
        List<String> requested = permissions == null
            ? Collections.emptyList() : Arrays.asList(permissions);
        assertEquals("Only the direct distribution may request APK installation",
            !BuildConfig.PLAY_DISTRIBUTION,
            requested.contains(Manifest.permission.REQUEST_INSTALL_PACKAGES));
    }
}
