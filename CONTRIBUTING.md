# Contributing

Choose one change, describe how a user benefits and add a test for the behavior. Run the commands in the [README](README.md) before opening a pull request. Windows CI uses a clean installation and no account.

- Use only invented data. Leave out personal paths, repository names, real screenshots, session files and sign-in links.
- Keep the demo offline. New data access needs an explicit user action and a matching explanation in [the privacy guide](PRIVACY.md).
- Keep the application free. Do not add advertising, analytics or payment requirements.
- Use `npm run test:browser -- --capture` after a build to regenerate demo screenshots. The filenames include a short content hash so a changed preview gets a new URL. Inspect the images, update the matching README links and remove superseded previews before committing. Run `npm run test:browser` again to verify the references.

To reproduce a bug, describe the app version, operating system, expected behavior and steps using synthetic examples. See [SECURITY.md](SECURITY.md) for sensitive issues.
