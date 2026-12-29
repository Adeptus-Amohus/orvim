# Install or update Orvim 0.4.66

English | [Русский](INSTALLATION.md)

The [public release](https://github.com/Adeptus-Amohus/orvim/releases/tag/v0.4.66) contains the APK, Windows installer, documentation, SHA-256 checksums, and licenses. Download the installer for your device and follow the steps below. A GitHub account and development tools are unnecessary.

## Android

You need Android 7.0 (API 24) or later, an ARM64 device (`arm64-v8a`), and an up-to-date Android WebView. The release contains an ARM64 APK. Health Connect has its own Android version and permission requirements.

1. Download [Orvim-0.4.66-Android-arm64.apk](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Android-arm64.apk).
2. Open the APK from your downloads. If your phone does not allow the installation, tap **Settings**, turn on **Allow from this source**, and go back.
3. Tap **Install**. If Google Play Protect offers to scan the app, accept and wait for the result.
4. Tap **Open**. You can now turn off the permission from step 2. If you are moving from another device, restore your portable backup, restart Orvim, and check your records.

Button names differ slightly on some phones. If your phone says the app is not compatible, it runs a 32-bit system or a version older than Android 7. If it reports a conflict with an existing package, it has an [older test APK](#migrating-from-an-older-test-apk).

The release uses app ID `local.lifeos.client`, version `0.4.66`, and `versionCode 4066`. Regular release updates retain the app ID and signing certificate and increase `versionCode`.

### Migrating from an older test APK

Test APKs up to and including 0.4.45 use a different signing certificate. Android requires you to uninstall the test build before installing a release build. Uninstalling can erase the app’s private database and device key.

1. In the old app, create a password-protected backup under **Settings → Data → Encrypted backup**. Save it outside the app’s private folder, keep a second copy on separate storage, and store the password separately.
2. **Test the restore** on a separate installation or device. Check your records and cover images, restart Orvim, and check them again. Keep the old APK and leave its installation in place until you have confirmed that the backup restores.
3. Once you have verified the backup, uninstall the old test build and install the release APK.
4. Restore the encrypted backup, check your records, and set up any external connections and widgets again.

Automatic backups depend on a device key, and CSV exports contain only part of your data. If you cannot verify the restore, keep the old installation until you can transfer your records safely. [Backups and recovery](BACKUPS.en.md)

## Windows

You need Windows 10 or 11 (x64) and Microsoft Edge WebView2 Evergreen Runtime. If WebView2 is missing, the installer needs an internet connection to download it from Microsoft.

1. Download [Orvim-0.4.66-Windows-x64-setup.exe](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Windows-x64-setup.exe). If your browser holds the file back, open the downloads list and choose to keep it.
2. Open the file. If Windows shows a warning, click **More info**, then **Run anyway**.
3. Follow the installer steps; there is no need to change the folder.
4. Open Orvim from the last installer step or from the Start menu.

If Orvim is already installed, see [Updates and verification](#updates-and-verification).

### Windows warning

The installer has no Authenticode signature, so Windows may report an unknown publisher. Continue only if you downloaded the file from the [official page](https://adeptus-amohus.github.io/orvim/?lang=en) or the [release](https://github.com/Adeptus-Amohus/orvim/releases/tag/v0.4.66).

If there is no **Run anyway** button, Smart App Control is probably on in Windows 11. It can block apps without a digital signature, and [there is no way to bypass it for a single app](https://support.microsoft.com/en-us/topic/what-is-smart-app-control-285ea03d-fa88-4d56-882e-6698afdb7003). Do not turn off protection for the whole computer just for Orvim. On a work computer, the administrator may have blocked the app.

### Checking the file with SHA-256

This step is optional. It shows that the file is complete and has not been replaced. Open PowerShell in the folder with the file and run:

```powershell
Get-FileHash .\Orvim-0.4.66-Windows-x64-setup.exe
```

Compare the result with the line for this file in [SHA256SUMS.txt](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/SHA256SUMS.txt). Letter case does not matter. You can check the APK on a computer the same way by using its name.

### Uninstalling

Open **Settings → Apps → Orvim → Uninstall**. Leave **Delete the application data** unchecked if you want to keep your records, and store a separate backup.

## First launch

1. Open Orvim. On **Home**, pick a day in the **Schedule**, press **+** next to the date, and choose **Task**.
2. Use **Thoughts** to jot down an idea, or open **Projects** to keep tasks and reference materials together.
3. Orvim follows the system language: English or Russian. To change it, open **Settings → Appearance → Language**. Core features work offline and without an Orvim account.

[Backups and recovery](BACKUPS.en.md) · [Ask a question or report a bug](../CONTRIBUTING.md#feedback-and-bug-reports)

## Updates and verification

1. Make a backup: **Settings → Data → Backup → Save a backup**. Save the file outside the app folder and remember the password.
2. Open **Settings → Data → Application** and select **Check for updates**, then **Download and install**. Orvim verifies the package and opens the system installer. This works in 0.4.50 and later.
3. On Android, confirm the installation. The first time, your phone asks you to allow Orvim to install apps: allow it and tap **Download and install** again.
4. On Windows, choose **Do not uninstall** in the “Already Installed” window and click **Next**. Keep the same folder. Your records stay in place.
5. Open Orvim and check your records.

You can also update manually: download the new file and install it over the current version without uninstalling it. On Windows, first close Orvim with **Exit** in the menu of its icon near the clock. If an uninstall window opens, leave **Delete the application data** unchecked: it erases your records.

If the update check returns a 404 in 0.4.46 or 0.4.47, update manually once. Android 0.4.49 also requires a one-time manual update. [0.4.66 release notes](releases/0.4.66.en.md)

The release report lists the checks performed on each platform. The 0.4.66 Android upgrade was tested on a Motorola moto g84 5G running Android 15. Testing did not cover every launcher, a physical device on API 24, a clean Windows installation without WebView2, or live AI, Google, Notion, and Health Connect accounts. [Verification report and build provenance](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Verification.md)
