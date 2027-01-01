# MediaPipe pose tracking (modified copy)

- Library: `@mediapipe/tasks-vision` 1.5.0, Google LLC, Apache-2.0 (`LICENSE`, `NOTICE`)
- Model: `pose_landmarker_lite.task`, Google LLC, Apache-2.0,
  sha256 `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`

**Changed in `vision_bundle.mjs`:** the original posts usage metrics to Google once a minute. That code no longer sends
anything and its address is gone, as is the default of loading files from Google's CDN. The privacy text in `NOTICE`
describes the original library, not this copy. When updating, make the same two changes again.
