# KabsuHayan

KabsuHayan is a student-to-student marketplace for the Cavite State University
(CvSU) Indang Main Campus. Students can list school and personal items for sale
or rent, coordinate campus meet-ups, and manage transactions in one place.

## Features

- CvSU student registration and account sign-in.
- Browse, search, buy, and rent campus listings.
- Seller-submitted listings reviewed by an admin before becoming public.
- Seller profiles, buyer ratings, and product reviews.
- Order status tracking, meet-up scheduling, and campus location details.
- Student messaging, notifications, and listing reports.
- Admin tools for managing student accounts, listings, and reports.

## Tech stack

- Client: React 18, Vite, React Router, Leaflet.
- Server: Node.js, Express 5, Mongoose.
- Database: MongoDB.

## Requirements

- Node.js 18 or newer and npm.
- MongoDB running locally or a MongoDB connection string.

## Local setup

From the repository root, copy the example environment files:

```sh
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Edit `server/.env` and set at least:

- `MONGODB_URI`: your MongoDB connection string. The default example connects to
  a local MongoDB server.
- `JWT_SECRET`: a private random secret of at least 32 characters. For example,
  generate one with `openssl rand -base64 48`.
- `PORT`: the API port. The example uses `3001`, matching the client
  configuration.
- `CLIENT_URL`: the client URL, normally `http://localhost:5173`.

Email delivery is optional for local marketplace use, but required for password
reset emails. Configure either the Brevo variables or the SMTP variables shown
in `server/.env.example` if you need that feature.

`client/.env` uses `VITE_API_URL=http://localhost:3001/api` by default. Keep it
aligned with the server's `PORT` if you change the API port.

Environment files contain local credentials and are git-ignored. Never commit
`server/.env`, `client/.env`, database credentials, email credentials, or
production secrets.

## Run the application

Install dependencies and start the API in one terminal:

```sh
cd server
npm install
npm run dev
```

Start the client in a second terminal:

```sh
cd client
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). The
client sends API requests to the server at `http://localhost:3001`.

To create or refresh an administrator account, add `ADMIN_NAME`, `ADMIN_EMAIL`,
and `ADMIN_PASSWORD` to `server/.env`, then run this once from the server
directory:

```sh
npm run create-admin
```

Use a unique password and remove `ADMIN_PASSWORD` from the environment file
after the account is created.

To build the client for production:

```sh
cd client
npm run build
```

## Team

Repository contributors identified from the project history:

- Gabriel Solis — [@cdgabrielsouls](https://github.com/cdgabrielsouls)
- [@justinemoahannocuenca-eng](https://github.com/justinemoahannocuenca-eng)

