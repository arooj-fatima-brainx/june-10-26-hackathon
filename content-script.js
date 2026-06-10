// content-script.js
// This script runs in the context of every web page

console.log("Focus Mode Activator content script loaded.");

// Override the Notification API to prevent notifications
const originalNotificationPermission = Notification.permission;
const originalNotificationRequestPermission = Notification.requestPermission;

Object.defineProperty(Notification, 'permission', {
  get: function() {
    return 'denied'; // Always report as denied when Focus Mode is active
  },
  set: function() {} // Prevent setting the permission
});

Notification.requestPermission = async function() {
  console.log("Focus Mode Activator: Notification.requestPermission() blocked.");
  // Send a message to the background script to indicate a blocked notification attempt
  chrome.runtime.sendMessage({ type: "notificationBlocked", origin: window.location.origin });
  return 'denied'; // Always return 'denied'
};

// Also try to intercept existing Notification objects if they are somehow created
class MockNotification extends EventTarget {
  constructor(title, options) {
    super();
    console.log(`Focus Mode Activator: Notification created: ${title}`, options);
    chrome.runtime.sendMessage({ type: "notificationBlocked", origin: window.location.origin, title: title });
    // Don't actually show the notification
  }
  static get permission() { return 'denied'; }
  static requestPermission() {
    return Promise.resolve('denied');
  }
  close() {
    console.log("Focus Mode Activator: Notification.close() called.");
  }
}

// Replace the global Notification object if it exists
if (typeof Notification !== 'undefined') {
  window.Notification = MockNotification;
}