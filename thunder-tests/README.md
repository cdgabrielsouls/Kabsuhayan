# Kabsuhayan API testing with Thunder Client

This folder is loaded by Thunder Client's workspace Git sync. The **Kabsuhayan API**
collection includes all 30 backend routes present when this collection was created.
The **Local** environment sets `apiUrl` to `http://localhost:5001/api`. Local tokens,
login data, and record IDs are read from an ignored `.env` file.

## Setup

1. Install the recommended **Thunder Client** VS Code extension
   (`rangav.vscode-thunder-client`) and open the repository root in VS Code.
2. Copy `thunder-tests/.env.example` to `thunder-tests/.env`. In Thunder Client,
   open the **Local** environment and use **Link to .env file** to link that
   local file. The root `.gitignore` excludes `.env` files.
3. Start the API from `server/`. `MONGODB_URI` is required in the untracked
   `server/.env`; set a random `JWT_SECRET` of at least 32 characters for
   authentication. `PORT` is optional and defaults to `5000`.
4. In Thunder Client, select the **Local** environment. Set `userEmail`,
   `userPassword`, `userName`, and optionally `studentNumber` before registering
   or logging in. Registration accepts only `@cvsu.edu.ph` email addresses and
   requires a password between 8 and 128 characters.
5. Copy the `token` from the Register account or Log in response into
   `userToken`. For Admin requests, set `ADMIN_NAME`, `ADMIN_EMAIL`,
   `ADMIN_PASSWORD` in `server/.env`, run `npm run create-admin` from `server/`,
   then log in with the admin account and copy its token into `adminToken`.
   Remove `ADMIN_PASSWORD` from `server/.env` after account setup.
6. Copy returned MongoDB `_id` values into the relevant environment IDs
   (`productId`, `otherUserId`, `notificationId`, `orderId`, `reportId`, or
   `targetUserId`) before running requests that need them.

The `.env` file and any credentials must stay local; do not commit real tokens,
passwords, student information, or IDs. The collection contains
write operations (create/update/delete, order placement, reporting, and admin
actions), so review each request before sending it and use a development
database.

## API coverage and notes

- Groups: System, Authentication, Users and Profiles, Products, Messages,
  Notifications, Orders, Reports, and Admin.
- There is no backend Favorites route. Favorites are currently held in local
  client state, so no Favorites request is included.
- Orders are implemented. Their status updates are role- and state-dependent;
  for example, the seller can move `To ship` to `To receive`, then the buyer can
  move `To receive` to `To review`, and the seller can complete the order.
- Product and user updates require ownership/admin authorization as enforced by
  the backend.
- The frontend's existing `client/.env.example` uses port `3001`; this Thunder
  environment targets the local backend on port `5001` and does not change
  frontend settings or application behavior. Update `apiUrl` if your backend
  uses a different port.

Thunder Client saves collections and environments under `thunder-tests` when
workspace Git sync is enabled. Keep the `.vscode/settings.json` workspace setting
and these files in Git to share the setup.
