# Sync between your devices

English | [Русский](SYNC_0_4.md)

## Pair devices on your local network

1. Keep Orvim open on both devices. Connect them to the same trusted private network. The PC can use Ethernet while the phone uses Wi-Fi.
2. On the PC, open **Settings → Data → Sync** and choose **Create connection on PC**.
3. On the phone, open the same section. Choose **Find devices**, pick the PC, compare its identifier, and enter the one-time pairing code, or choose **Scan QR code**. The code expires after five minutes. You can also enter the address manually.
4. If discovery fails, check whether guest Wi-Fi, client isolation, a VPN, or a firewall is blocking the connection. On Windows, allow Orvim on the private network. It uses TCP port 42673 and UDP port 42674.

## Review changes before applying them

Compare incoming additions, edits, and deletions with your local records. Select the changes you want to apply. If a task, event, thought, or material has a conflict, you can keep the local version as a separate copy. Orvim creates a backup before applying changes. Removals come first in the list, with the number of records that will disappear from this device above them; clear the mark to keep a record. While changes wait for your review, the settings button shows a dot. **Keep everything as it is now** settles all listed differences with the values shown, but never accepts a removal. Local settings, API keys, and appearance preferences stay on each device.

Pairing protects the exchange and the contents are encrypted. Network addresses and traffic timing are still visible to others on the network. Share pairing codes only between your own devices and revoke pairings you no longer use. Sync is available on a local network. Older WebDAV settings no longer sync records.

## Move to another device without a network

Since 0.4.56, the settings no longer offer a separate file transfer that merges records. Save a [password-protected backup](BACKUPS.en.md) instead and restore it on the other device under **Settings → Data → Backup → Choose file**. Restoring replaces the records on that device rather than merging them. Orvim shows what the file contains before anything changes.

[Backups and recovery](BACKUPS.en.md) · [Data and privacy](PRIVACY.en.md)
