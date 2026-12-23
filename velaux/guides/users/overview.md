---
title: Overview
---

:::tip
The User Management feature only works when you're using VelaUX UI console.
:::

Once VelaUX is installed, there's a built-in administrator user with full access to the system. It is recommended to use the admin user only for the initial configuration, then switch to another user or configure the SSO integration.

## Local users/accounts

The local users/accounts feature serves two main use-cases:

* For scripts and other API clients: create a local user with only the roles it needs, then get a token with `POST /api/v1/auth/login` and `{"username": "...", "password": "..."}`. Send the `accessToken` as `Authorization: Bearer <token>`; it lasts an hour, and `GET /api/v1/auth/refresh_token` with the `RefreshToken` header returns a new one-hour token, until the refresh token expires 24 hours after login.
* For a small team, where SSO would be overkill, local users can be the only way to sign in.

### Get full users list

Users with **User Management** permission see **Users** under **Admin** in the user menu, which lists every user.

![user list](https://kubevela.io/images/1.3/user-dashboard.jpg)

The list shows each user's name, alias, platform roles and last login time.

### Creating users

Click the `New User` button, you can open the drawer page for creating a user. Fill in the required fields, such as the user's name, email and password. Click the `Create` button then complete.

### Enable/disable users

Click **Disable** on a user to stop them at once, or **Enable** to let them back. A disabled user:

* can't sign in, with a password or through SSO;
* is refused on every request with a token they already hold, and their session can't be refreshed, so an open browser tab ends with **Your account is disabled(14012)**;
* takes every [access key](./access-keys.md) they made down with them, and a disabled service account's keys stop too.

Their roles and project memberships are kept, so **Enable** restores what they had; they sign in again, since disabling ended every session they had. VelaUX won't disable the only administrator who can still sign in.

### Reset user's password

You can click the reset password button and input a new password then commit it.

### Updating users

For existing users supports updating alias and platform role information. If a user has an empty email, support set a new email.

## SSO

SSO is our recommended way, please refer to [SSO login](sso.md) document.
