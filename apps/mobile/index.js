// The background task is defined here, not in a route: the OS can start the
// app only to run it, before (or without) any screen mounting.
import 'expo-router/entry';
import './bgTasks/transactionAlertsTask';
