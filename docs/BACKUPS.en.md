# Backups and recovery

Orvim 0.4.58 adds a password hint, a backup reminder and a password-protected export for AI. The file preview before restoring remains. Selecting another file replaces the pending preview. Confirm after checking its contents. Keep a portable encrypted copy outside the application folder.

English | [Русский](BACKUPS.md)

## Create or restore

Open **Settings → Data → Backup**. It has four actions:

- **Save** creates a portable copy of records and images protected with a password of at least 12 characters. Repeat the password and save the file outside the app directory. Orvim does not store the password.
- **Export for AI** saves a password-protected ZIP (AES-256) with one text file, `orvim-export.md`. Choose the period: a month, 3 months, a year or all time; planned records are included. The file has no images, internal fields or API keys and starts with a summary and a request for the AI to review the period. Starting with 0.4.65, the headings and the request are written in the interface language. The archive opens in 7-Zip or WinRAR. Extract it and give the AI the file, or give the archive and the password to an AI that can extract archives. This is not a backup and cannot be restored.

Files attached to entries go into the protected backup as well, so it may grow beyond the 160 MB limit, which applies to records and covers. Automatic internal backups refer to the files instead of copying them. A backup with files opens in Orvim 0.4.66 or later.

- **Choose file** opens either a plain JSON backup or a password-protected backup through the same file picker. For a protected copy, enter its password first. Review the preview and confirm restoration: this replaces the current workspace. Records stay unchanged until confirmation.
- **Open backups** (the "Go back to earlier records" row) returns the workspace to a copy that Orvim made by itself after changes or before a large removal. Type `Orvim` to confirm; one more copy of the current state is saved first. These copies open only on the same device.

## Hint and reminder

The backup password cannot be recovered: without it, or the fingerprint below, the file does not open. To avoid forgetting it, add a hint: it is stored in the file as plain text and shown during restore, including on the startup screen. A hint that contains the password is rejected. A modified hint makes the file unreadable, so it cannot be swapped. Backups with a hint open in 0.4.58 and later.

When this device has had no password-protected backup for 14 days, the app reminds you. "Later" postpones the reminder for 3 days. The date of the last backup is shown in the "Save a backup" row. Once a month, open a backup through "Choose file" to check that you remember the password: records do not change until you confirm.

## Fingerprint on Android

On Android 11 and later, when saving a backup you can tick "Open this backup on this phone with a fingerprint" and confirm with your finger. The backup password is then encrypted with an Android Keystore key that only a fingerprint unlocks. When you restore that backup on the same phone, an "Open with fingerprint" button appears.

The fingerprint does not replace the password. The file is still encrypted with the password, and on another phone, on a PC or after a phone reset only the password opens it. Adding a new fingerprint in Android makes the system erase the key: open the backup with its password once, then turn the fingerprint on again with the next backup. Passwords of the latest 20 backups are kept; "Delete all personal data" erases them. There is no fingerprint option on PC.

## Restore

Before replacing records, the installed app creates an internal safety snapshot. If it fails, restoration stops. After a successful restore, **Undo restore** is available during the current session. A wrong password, damaged file or unsupported format must not replace records.

Previously exported plain JSON backups remain supported. New user backups are created with a password only. Plain JSON is limited to 100 MB; a protected file is limited to 160 MB, matching the native reader and decryption service. Document validation still applies. CSV and exchange files are not complete backups. The extra JSON/CSV export, history manager and file exchange controls have been removed from this settings interface.

Managed backups include records and cover images, excluding connection settings and secrets. A password typed into a note remains ordinary text. [Encryption details (Russian)](ENCRYPTION.md)

## Sync is separate

**Settings → Data → Sync** exchanges records between paired Windows/Android devices on the local network. API keys and device settings stay on each device. Deletions and mistakes may propagate, so sync does not replace an independent password-protected backup.

## Automatic safety snapshots and locations

Since 0.4.24, the installed app encrypts its database and automatic snapshots with a device key. Reinstalling may lose that key. Create a separate password-protected backup before reinstalling or moving to another device. Automatic mirroring to external folders is disabled; older external files may still be unencrypted.

During normal use, changes create at most one snapshot per hour. Starting the app or performing an important operation may create extra snapshots. The latest 24 snapshots are retained, plus the newest snapshot of each of the last 7 days and 4 weeks, so a mistake noticed days later can still be undone. These automatic safeguards remain active even though the extra history manager is no longer shown in settings.

- **Windows:** the existing `Documents/Life OS/backups` folder is retained; otherwise `Documents/Orvim/backups` is used. Windows may redirect Documents.
- **Android:** internal snapshots are in the private app directory. Save independent password-protected copies elsewhere through the system file picker.
- **User backup:** your chosen location. Keep an additional copy off the device.

The name change from Life OS to Orvim preserves the existing database location.

## Verify a transfer

1. Wait for records to finish saving on the source device.
2. Create and independently save a password-protected backup.
3. Install a compatible version on the receiving device.
4. Use Choose file, enter the password, review the preview and confirm replacement.
5. Check records and images, restart Orvim and check again. Enter provider API keys separately.

Keep the original installation until the result is verified.

## Compatibility and startup recovery

The SQLite schema is 3 and the workspace document version is 32. Unsupported newer data must produce an error. Versions older than 0.4.24 cannot read the encrypted SQLite file directly.

If the app opens empty or reports an error, stop syncing and preserve source files and backups. Do not uninstall or replace an open SQLite database together with its WAL/SHM files. If the database cannot open, use the startup screen's protected-backup recovery flow.

Android may block downgrades to a lower versionCode. [Manual installation and signing requirements (Russian)](UPDATES.md#установка-и-откат).
