# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Push notifications: set up once

The app and the server are ready. Until these steps are done the app works as before, only without notifications.

1. **Android, Firebase project.** Create a project at [console.firebase.google.com](https://console.firebase.google.com) and add an Android app with the package name `com.ashparsh.hairone`. Download `google-services.json`, put it at `frontend/android/app/google-services.json` and commit it. The build picks it up by itself.
2. **Android, key for sending.** In Firebase open Project settings, Service accounts, and generate a new private key. Run `eas credentials`, choose Android and the build profile, then Google Service Account, and upload the key for push notifications (FCM V1). Do not commit this file, it is secret.
3. **iPhone.** Run `eas credentials`, choose iOS and the build profile, then Push Notifications, and let it create the Apple push key. This needs a paid Apple developer account.
4. **New build.** Run `eas build` for both platforms and put the new version in the stores. Notifications need native code, so `eas update` alone is not enough.

The version and the runtime version start at 0.0.1 for the first release in the stores. `eas update` reaches only builds with the same runtime version, so raise both when native code changes.

Test on a real phone: notifications do not work in the browser and may not work on an iPhone simulator.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
