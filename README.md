# Form & Foundry

## Run locally

The website and registration API need to run through the Node server; opening `index.html` directly will not submit registrations.

1. Install Node.js 18 or newer.
2. In PowerShell, from this project folder, configure the owner password and a random session secret:

   ```powershell
   $ownerPassword = Read-Host "Choose an owner password (12+ characters)" -AsSecureString
   $env:OWNER_PASSWORD = (New-Object System.Net.NetworkCredential("", $ownerPassword)).Password
   $bytes = New-Object byte[] 48
   [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
   $env:SESSION_SECRET = [Convert]::ToBase64String($bytes)
   npm start
   ```

3. Visit `http://127.0.0.1:3000`. Gym owners can select **Owner access** in the footer and sign in with `OWNER_PASSWORD`.

The server creates `.form-and-foundry/registrations.csv` in the current user's home directory when the first registration is received. The CSV is kept outside the server's public file routes; signed-in owners can review registrations or download the file from the owner dashboard.

## Hosting and privacy

For registrations from public visitors, deploy the site and server together behind HTTPS. Configure `OWNER_PASSWORD`, `SESSION_SECRET`, `NODE_ENV=production`, `HOST=0.0.0.0`, and the hosting provider's `PORT`. Use a persistent private disk and set `REGISTRATIONS_CSV` to a path on it; temporary deployment filesystems can lose registrations during redeploys. Keep CSV backups private and limit access to authorized gym staff. Do not put owner credentials in `script.js` or other browser files.

This starter stores contact details in a CSV file rather than a database. Choose an appropriate retention period and follow the privacy rules that apply to your gym and location.

## Tests

Run the focused backend validation and CSV tests with `npm test`.
