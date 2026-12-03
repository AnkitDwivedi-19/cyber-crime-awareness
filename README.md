# Cyber Crime Awareness Website

A responsive multi-page website built with HTML, CSS, Bootstrap 5 and vanilla JavaScript. Booking requests are saved to SQLite using Node.js 26's built-in `node:sqlite` module.

## Pages
- `/` — Home
- `/about.html` — About
- `/cyber-crimes.html` — Types of cybercrime
- `/legal-awareness.html` — Legal awareness
- `/booking.html` — School/college session booking
- `/contact.html` — Contact
- `/admin.html` — Secure admin login and booking dashboard

## Requirements
- Node.js 26 or newer
- npm

## Run locally (Windows PowerShell)
1. Extract the project ZIP into a folder.
2. Open PowerShell in that folder and run `npm install`.
3. Copy the example environment file: `Copy-Item .env.example .env`.
4. Open `.env` and set `SESSION_SECRET` to a long random value. You can generate one with:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   Copy the generated value after `SESSION_SECRET=`. Keep `.env` private and never upload it.
5. Start the server: `npm start`.
6. Visit `http://localhost:3000`.
7. Open `http://localhost:3000/admin.html` to sign in.

## Demo admin credentials
- Username: `admin`
- Password: `Admin@12345`

Change `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env` before publishing the site. The password is checked server-side and never sent to the browser. Admin sessions use signed, HttpOnly, SameSite cookies and expire after eight hours. Login attempts are rate-limited.

## Admin features
- View booking requests and their contact/session details.
- Dashboard totals for total, pending, approved and rejected requests.
- Change a request to New, Contacted, Approved (stored as `Confirmed`), Completed or Rejected (stored as `Cancelled`).
- Delete a booking.
- Log out and end the browser session.

The database is created automatically at `data/bookings.sqlite`. Back it up securely; it contains personal contact information.

## Before public production use
- Replace the demo username and password with unique credentials and set a new random `SESSION_SECRET`.
- Deploy behind HTTPS (`NODE_ENV=production` enables the Secure cookie flag).
- Add CSRF protection and consider multi-admin accounts/roles for a public deployment.
- Add an appropriate privacy notice, consent and retention policy. Limit access to booking data and back up the database securely.
- The booking form creates a request; it does not automatically confirm a date.
