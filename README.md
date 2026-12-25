# Noor Dental

Demo appointment booking site in English and Arabic. Patients book and cancel online, and staff sign in to see the schedule. The database makes double bookings impossible.

Built with Node.js, SQLite, and plain HTML, CSS and JavaScript, with no packages. Noor Dental is not a real clinic.

## Online demo

https://tamim292.github.io/noor-dental/

The online demo has no server. `public/demo.js` stands in for it and keeps bookings in your own browser. The staff password there is `demo`. Run the project yourself for the real server and database.

## Run it

Needs Node.js 24.2 or newer. There is nothing to install.

    npm start
    npm test

Open http://localhost:8125, or http://localhost:8125/#clinic for staff. The first start creates a staff password in `data/staff-password.txt`.

## Settings

| Variable | Use |
|---|---|
| `STAFF_PASSWORD` | Staff password. Set this on a live server. |
| `PORT` | Port, 8125 by default |
| `DATA_DIR` | Folder for the database. On a host, use a disk that is kept between restarts. |
| `TRUST_PROXY` | Set to `1` only when the site runs behind a hosting proxy |

Services and opening hours are at the top of `rules.js`.