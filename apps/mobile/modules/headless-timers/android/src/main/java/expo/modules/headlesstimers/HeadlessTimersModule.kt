package expo.modules.headlesstimers

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Keeps JS timers running while the app runs with no activity.
 *
 * When the OS starts the app only to run a background task, React Native is
 * never resumed, and its timer manager fires setTimeout/setInterval only
 * while the host is resumed or a headless JS task is active. Starting a
 * headless task for the length of the background work un-freezes them; the
 * JS side finishes the task (by settling the promise its registered task
 * returns) when the work is done, or the timeout ends it.
 */
class HeadlessTimersModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HeadlessTimers")

    AsyncFunction("startAsync") { taskKey: String, timeoutMs: Double ->
      val reactContext = appContext.reactContext as? ReactContext
        ?: throw Exceptions.ReactContextLost()
      HeadlessJsTaskContext.getInstance(reactContext).startTask(
        HeadlessJsTaskConfig(taskKey, Arguments.createMap(), timeoutMs.toLong(), true)
      )
    }.runOnQueue(Queues.MAIN)
  }
}
