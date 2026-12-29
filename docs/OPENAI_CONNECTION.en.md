# Set up OpenAI in Orvim

English | [Русский](OPENAI_CONNECTION.md)

1. Create an API key for your project on the [OpenAI API keys page](https://platform.openai.com/api-keys).
2. In the installed Orvim app, open **Settings → Connections → AI assistant** and choose **OpenAI**.
3. Paste your API key and save it. The key field clears after a successful save. The status confirms the key is stored on the device. Set up each device separately. Backups and sync do not include keys.
4. Check the connection or load models, then choose an available text model. You can enter the exact API model name if you know it.
5. Open the AI assistant. Select the sections you want to share, enter a request, and send it. Review proposed changes before applying them.

The Files button in the chat attaches up to 40 files to a message. On a computer you can also drop files on the window or paste them with Ctrl+V, on a phone use Share → Orvim: they stay on the device until you send the message. Orvim reads them on the device: it takes the text of PDF, DOCX, XLSX, PPTX, ODT, RTF, CSV and text files and makes photos and scans smaller. The AI provider receives that text and those pictures, plus the names of your accounts, categories and projects; with pictures, also the names of your database entries. In text, long numbers (cards, accounts, personal IDs, phones) are replaced by their last four digits; in photos and scans they stay visible. Pictures need a model that can see them. Changes are saved only after you approve them.

The connection check fetches a model list. Your selected records are sent only when you submit a request to the assistant.

## Troubleshooting

- **401** usually means the key is invalid or revoked. Check it and save a valid key.
- **403** means the key or project lacks permission for the feature or model.
- **404** can indicate an incorrect model name. Refresh the models and select an available one.
- **429** can indicate rate or spending limits. Check [API billing](https://platform.openai.com/settings/organization/billing/overview) and your project’s limits.
- If you cannot connect, check the device’s internet connection. Use the installed APK or EXE to save credentials.

[Installation](INSTALLATION.en.md) · [Data and privacy](PRIVACY.en.md)
