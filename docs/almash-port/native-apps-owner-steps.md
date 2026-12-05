# Phone apps: owner steps (all brands)

Every brand app is built (Expo shell, Firebase phone alerts, app link files, apps-native workflow, docs/apps/native-publish.md). Only the account steps below are open. Each is done once, then repeated per brand where marked.

## One time, for Almash Corp
1. Apple Developer Program: enrol Almash Corp (needs a D-U-N-S number). Note the Team ID.
2. Google Play Console: create an organisation account for Almash Corp.
3. Expo: create an account and an access token. Add it as `EXPO_TOKEN` in each brand repo secrets.
4. Firebase: create one project, add an iOS and an Android app per brand, download `GoogleService-Info.plist` and `google-services.json`. Upload the APNs key under Cloud Messaging.

## Per brand
Brands: AdRunners, TokenRocket, PiggyBank, BuyBack, CleanGuys, Boook, Ajar, Zillions.
1. Server env: `FCM_SERVICE_ACCOUNT` (Firebase service account JSON), plus the app link values (`APPLE_TEAM_ID` and `ANDROID_CERT_SHA256`, or `APP_APPLE_TEAM_ID` and `APP_ANDROID_CERT_SHA256` on TokenRocket, Ajar, Zillions, BuyBack).
2. Put the two Firebase files in `apps/<brand>-native` as the repo docs say.
3. Run the apps-native workflow, then submit the build in App Store Connect and Play Console.
4. PiggyBank: the store listing is a draft and needs legal review before submission.
