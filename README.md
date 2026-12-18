<p align="center">
  <img src="assets/brand/logo.png" width="68" alt="">
</p>
<h1 align="center">Momenta for Android and iOS</h1>
<p align="center">Share a photo. Start a conversation. Decide together when to share your profiles.</p>
<p align="center">
  <a href="https://github.com/shmuellk/momenta-umbrella/blob/81b5064827bdfd75e3e0126e357128275c8fc99f/assets/momenta-teaser.mp4">
    <img src="https://raw.githubusercontent.com/shmuellk/momenta-umbrella/81b5064827bdfd75e3e0126e357128275c8fc99f/assets/momenta-teaser.webp" width="864" alt="An anonymous conversation in Momenta leads to both people sharing their profiles">
  </a>
</p>
<p align="center">
  <strong><a href="https://github.com/shmuellk/momenta-umbrella/blob/81b5064827bdfd75e3e0126e357128275c8fc99f/assets/momenta-teaser.mp4">▶ Watch with sound (16s)</a></strong> ·
  <a href="docs/momenta-android.mp4">Android walkthrough</a> ·
  <a href="#iphone-preview">iPhone preview</a> ·
  <a href="https://www.figma.com/design/xE3AmkvwDCv4gTLwmjz2X7/Momenta-Studio-AI?node-id=0-1">Figma</a> ·
  <a href="https://github.com/shmuellk/momenta-umbrella">Full project</a> ·
  <a href="https://github.com/shmuellk/momenta_server/tree/5a30dee2813e7c37fef75d797373d284f499b4fd">Server</a>
</p>

Momenta is an English-language React Native app built with Expo. People can publish photos, comment, react and start direct conversations. In an anonymous match, the app keeps both profiles hidden until the server confirms mutual consent. Declining leaves the conversation anonymous.

**[Run the demo](#run-the-demo)** · **[Connect the local API](#connect-the-local-api)** · **[Explore the code](#explore-the-code)**

## Run the demo

Use Node.js 20.19.5 or a compatible newer LTS and npm. Choose the platform you want to run.

| Platform | Local prerequisites |
| --- | --- |
| Android | Android SDK platform 35, platform tools, a JDK compatible with Gradle 8.13 and an emulator or USB debugging device |
| iOS | macOS, Xcode with an iPhone Simulator runtime and CocoaPods. The deployment target is iOS 15.1 or newer. |

```sh
git clone https://github.com/shmuellk/Momenta.git
cd Momenta
npm ci
```

For Android, start the emulator and run the following command.

```sh
npm run android -- --port 8090
```

For iPhone Simulator, run the following on your Mac.

```sh
npm run ios -- --port 8090
```

Keep Metro running. Expo generates the native project on first build. Leave `EXPO_PUBLIC_API_URL` unset in your shell and local env files for the offline demo. The initial installation needs internet access. Demo accounts, posts and simulated chats live on the device. Use fictional details only.

| Try it | What to look for |
| --- | --- |
| Choose **I already have an account**, then **Sign in** | The demo prefills `dana@example.com` and `Momenta1!`. New demo accounts use the on-screen code `4286`. |
| Open **New post** | Tap the collage to publish the sample photo, select a gallery image or try the simulated viewfinder. The camera icon switches to the device camera. |
| Open **Chats** | Search for a contact or choose **Anonymous chat**. Test accepting and declining reveal requests with simulated peers. |
| Open **Profile** | Browse your published moments. The gear opens profile settings, password changes and sign-out. |

### Android preview

[Watch the 19-second recording](docs/momenta-android.mp4) of an Android emulator connected to a local server with fictional accounts.

<p align="center">
  <img src="docs/screens/welcome.jpg" width="24%" alt="Welcome screen with a beach photo and two floating characters">
  <img src="docs/screens/feed.jpg" width="24%" alt="Photo feed with likes and comments">
  <img src="docs/screens/match.jpg" width="24%" alt="Anonymous matching with animated speech bubbles">
  <img src="docs/screens/reveal.jpg" width="24%" alt="Paired profile photos after both people accepted the reveal">
</p>

### iPhone preview

These screens come from the offline demo on an iPhone 17 simulator. Open **Chats** and select the first conversation to answer a profile reveal request.

<p align="center">
  <img src="docs/screens/ios-feed.jpg" width="24%" alt="Momenta photo feed on iPhone">
  <img src="docs/screens/ios-preview.jpg" width="24%" alt="A photo with an editable caption before publishing">
  <img src="docs/screens/ios-inbox.jpg" width="24%" alt="Anonymous and direct chats">
  <img src="docs/screens/ios-anonymous.jpg" width="24%" alt="Anonymous conversation with the choice to share a profile or stay anonymous">
</p>

## Connect the local API

To run both repositories at a tested pair of revisions, use the [umbrella setup](https://github.com/shmuellk/momenta-umbrella#run-the-full-stack). For separate checkouts, use two terminals from the parent of `Momenta/`. Stop any previous Metro instance first.

**Terminal 1** starts Express, Socket.IO, an authenticated MongoDB instance and a local SMTP inbox. The first launch downloads MongoDB.

```sh
git clone https://github.com/shmuellk/momenta_server.git
cd momenta_server
npm ci
npm run local -- --seed
```

Wait for the sample account count and check [API readiness](http://127.0.0.1:5001/health). The [server guide](https://github.com/shmuellk/momenta_server/tree/5a30dee2813e7c37fef75d797373d284f499b4fd#readme) covers persistence, restart and test data.

**Terminal 2** connects a debug build. Install dependencies with `npm ci` in the client first if you skipped the demo. Choose one of these commands from the `Momenta` folder.

```sh
# Android
npm run android:local

# iPhone Simulator on macOS
npm run ios:local
```

The simulator can reach the Mac's loopback address directly. A physical iPhone needs a reachable HTTPS API URL. Use the photo library on the simulator and a device to exercise camera capture.

For an installed Android debug build, run `npm run start:local` and reopen Momenta. The Android scripts forward ports 5001 and 8090 via ADB and set the API origin. With another shell, put `EXPO_PUBLIC_API_URL=http://127.0.0.1:5001` in the client's ignored `.env.local` and run the following.

```sh
adb reverse tcp:5001 tcp:5001
adb reverse tcp:8090 tcp:8090
npm run android -- --port 8090
```

To switch back to the demo, remove the API setting, stop Metro and restart the demo command for your platform. For a separate remote test backend, use its HTTPS origin with the ordinary command. Expo includes this value in the app bundle. Never put credentials in it.

### Check a connected session

1. The login form starts empty. Sign in with the seeded account `dana@example.test` and `LocalMomenta77`. Like a post, add a comment, search for `noa` in **Chats**, send a message and reopen the room to check the stored history.
2. Register a separate test account. Read the six-digit code in the [development inbox](http://127.0.0.1:8025/) on your computer. It expires after five minutes. All test mail stays local.
3. Go to **Profile**, tap the gear and choose **Two-step verification**. Confirm your password, scan the QR code or enter the manual key in an authenticator, and submit the current code. Save the eight backup codes when shown.
4. Sign out and sign in again with a fresh authenticator code or a single-use backup code. The authenticator changes codes every 30 seconds. Live session tokens stay in memory, so a cold start requires another login.

### Check message delivery

Open the same conversation on two devices signed in to different accounts. Send a message as the other person opens the chat. Then interrupt the second device’s connection, send another message and reconnect. Both messages should appear once without reopening the room. After the server acknowledges each room join, the client refreshes history and merges it with live messages by ID. The [socket tests](__tests__/chatSocket.test.js) also cover delayed acknowledgments, account changes and profile visibility.

## Explore the code

| Area | Implementation |
| --- | --- |
| Navigation and identity | [App.js](App.js) switches between registration and signed-in stacks. [session.js](session.js) separates demo persistence from live sessions. |
| Photos | [Publish.js](screens/Publish.js) prepares a square crop and handles preview, upload, retry and the publish receipt. |
| Conversation privacy | [chatModel.js](models/chatModel.js) normalizes room state and checks socket sessions. [Conversation.js](components/Conversation.js) presents anonymous, waiting, declined and revealed states. |
| Network boundary | [api.js](api.js) scopes the bearer token to the configured API. [config.js](config.js) selects the data source. |
| Motion | [Five vector animations](assets/motion) cover welcome, likes, posting, matching and reveal. [The motion provider](components/motion.js) respects reduced motion and suspends decorative animation off-screen. |

[Watch the animation showcase](docs/momenta-motion.mp4) · [Explore the 42 design screens and states in Figma](https://www.figma.com/design/xE3AmkvwDCv4gTLwmjz2X7/Momenta-Studio-AI?node-id=0-1)

## Tests and credits

```sh
npm test -- --watchman=false
```

The [client tests](__tests__) cover authentication, motion settings, demo persistence, consent and socket behavior. Run `npm test` in the server checkout for integration tests with isolated MongoDB, SMTP, HTTP and socket services.

The people depicted in the demo are AI-generated. [Image prompts](assets/Image-prompts.txt) and [asset credits](assets/Notices.txt) document the artwork, landscape photography, fonts and icons.
