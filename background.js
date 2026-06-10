// Service worker script

// Initialize focusMode and other states if they don't exist
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['focusMode', 'sessionSummary', 'whitelistedDomains', 'lastSession', 'sessionStartTime'], (result) => {
    if (result.focusMode === undefined) {
      chrome.storage.local.set({ focusMode: false });
    }
    if (result.sessionSummary === undefined) {
      chrome.storage.local.set({
        sessionSummary: {
          blockedCount: 0,
          blockedSites: {} // { "example.com": count, "another.com": count }
        }
      });
    }
    if (result.whitelistedDomains === undefined) {
      chrome.storage.local.set({ whitelistedDomains: [] });
    }
    if (result.lastSession === undefined) { // Initialize lastSession as well
      chrome.storage.local.set({
        lastSession: null // Initialize as null to indicate no previous session
      });
    }
    if (result.sessionStartTime === undefined) {
        chrome.storage.local.set({ sessionStartTime: null }); // Initialize as null
    }
  });
});

// Function to get the current focusMode state
async function getFocusModeState() {
  const result = await chrome.storage.local.get(['focusMode']);
  return result.focusMode;
}

// Function to get the current session summary
async function getSessionSummary() {
  const result = await chrome.storage.local.get(['sessionSummary']);
  return result.sessionSummary;
}

// Function to get whitelisted domains
async function getWhitelistedDomains() {
  const result = await chrome.storage.local.get(['whitelistedDomains']);
  return result.whitelistedDomains || [];
}

// Function to get the last session summary
async function getLastSession() {
  const result = await chrome.storage.local.get(['lastSession']);
  return result.lastSession;
}

// Function to get the session start time
async function getSessionStartTime() {
  const result = await chrome.storage.local.get(['sessionStartTime']);
  return result.sessionStartTime;
}

// Function to set the focusMode state
async function setFocusModeState(state) {
  await chrome.storage.local.set({ focusMode: state });
}

// Register content script to block notifications
async function registerContentScript() {
  try {
    // Ensure the content script only gets registered if it's not already
    const scripts = await chrome.scripting.getRegisteredContentScripts();
    const isRegistered = scripts.some(script => script.id === 'focusModeBlocker');

    if (!isRegistered) {
      await chrome.scripting.registerContentScripts([{
        id: 'focusModeBlocker',
        matches: ['<all_urls>'],
        js: ['content-script.js'],
        runAt: 'document_start' // Run as early as possible
      }]);
      console.log("Content script registered: Notifications blocking active.");
    }
  } catch (error) {
    console.error("Error registering content script:", error);
  }
}

// Unregister content script
async function unregisterContentScript() {
  try {
    const scripts = await chrome.scripting.getRegisteredContentScripts();
    const isRegistered = scripts.some(script => script.id === 'focusModeBlocker');

    if (isRegistered) {
      await chrome.scripting.unregisterContentScripts({ ids: ['focusModeBlocker'] });
      console.log("Content script unregistered: Notifications blocking inactive.");
    }
  } catch (error) {
    console.warn("Error unregistering content script (may not have been registered):", error);
  }
}

// Function to toggle Focus Mode
async function toggleFocusMode() {
  const currentState = await getFocusModeState();
  const newState = !currentState;
  await setFocusModeState(newState);

  if (newState) {
    // Focus Mode is ON
    console.log("Focus Mode ON: Notifications will be suppressed.");
    await chrome.storage.local.set({ sessionStartTime: Date.now() }); // Set session start time
    await registerContentScript(); // Register content script
  } else {
    // Focus Mode is OFF
    console.log("Focus Mode OFF: Notifications restored.");
    await unregisterContentScript(); // Unregister content script

    const currentSessionSummary = await getSessionSummary();
    if (currentSessionSummary.blockedCount > 0) {
      await chrome.storage.local.set({ lastSession: currentSessionSummary });
      console.log("Current session summary saved as lastSession.");
    } else {
      await chrome.storage.local.set({ lastSession: null }); // No blocked notifications, so no last session to report
    }

    // Reset session summary and start time when Focus Mode is turned OFF
    await chrome.storage.local.set({
      sessionSummary: {
        blockedCount: 0,
        blockedSites: {}
      },
      sessionStartTime: null // Clear session start time
    });
    console.log("Session summary reset and start time cleared.");
  }
}

// Update icon and badge when focusMode state changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.focusMode) {
    const isFocusModeOn = changes.focusMode.newValue;
    if (isFocusModeOn) {
      chrome.action.setBadgeText({ text: 'ON' });
      chrome.action.setBadgeBackgroundColor({ color: '#FF0000' }); // Red for ON
      // TODO: Set specific "ON" icon
    } else {
      chrome.action.setBadgeText({ text: 'OFF' });
      chrome.action.setBadgeBackgroundColor({ color: '#00FF00' }); // Green for OFF
      // TODO: Set specific "OFF" icon
    }
  }
});

// Set initial icon and badge and content script state when service worker starts
chrome.runtime.onStartup.addListener(async () => {
  const isFocusModeOn = await getFocusModeState();
  if (isFocusModeOn) {
    chrome.action.setBadgeText({ text: 'ON' });
    chrome.action.setBadgeBackgroundColor({ color: '#FF0000' });
    await registerContentScript(); // Ensure content script is registered if Focus Mode was ON on startup
  } else {
    chrome.action.setBadgeText({ text: 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: '#00FF00' });
    await unregisterContentScript(); // Ensure content script is unregistered
  }
});

// Handle toolbar icon click
chrome.action.onClicked.addListener(toggleFocusMode);

// Listen for messages from content scripts and popup
chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
  if (message.type === "notificationBlocked") {
    const isFocusModeOn = await getFocusModeState();
    const whitelistedDomains = await getWhitelistedDomains();
    const url = new URL(message.origin);
    const domain = url.hostname;

    if (isFocusModeOn && !whitelistedDomains.includes(domain)) { // Only block and track if FM is ON and not whitelisted
      const result = await chrome.storage.local.get(['sessionSummary']);
      const summary = result.sessionSummary;

      summary.blockedCount++;
      summary.blockedSites[domain] = (summary.blockedSites[domain] || 0) + 1;

      await chrome.storage.local.set({ sessionSummary: summary });
      console.log(`Notification blocked from ${domain}. Total blocked: ${summary.blockedCount}`);
    } else if (isFocusModeOn && whitelistedDomains.includes(domain)) {
      console.log(`Notification from whitelisted domain ${domain} allowed.`);
    }
  } else if (message.type === "toggleFocusMode") {
    await toggleFocusMode();
  } else if (message.type === "addWhitelistedDomain") {
    const domainToAdd = message.domain;
    const result = await chrome.storage.local.get(['whitelistedDomains']);
    const whitelistedDomains = result.whitelistedDomains || [];

    if (!whitelistedDomains.includes(domainToAdd)) {
      whitelistedDomains.push(domainToAdd);
      await chrome.storage.local.set({ whitelistedDomains: whitelistedDomains });
      console.log(`Domain ${domainToAdd} added to whitelist.`);
    }
  } else if (message.type === "removeWhitelistedDomain") {
    const domainToRemove = message.domain;
    const result = await chrome.storage.local.get(['whitelistedDomains']);
    let whitelistedDomains = result.whitelistedDomains || [];

    whitelistedDomains = whitelistedDomains.filter(domain => domain !== domainToRemove);
    await chrome.storage.local.set({ whitelistedDomains: whitelistedDomains });
    console.log(`Domain ${domainToRemove} removed from whitelist.`);
  } else if (message.type === "getStatus") {
    const focusMode = await getFocusModeState();
    const sessionSummary = await getSessionSummary();
    const whitelistedDomains = await getWhitelistedDomains();
    const lastSession = await getLastSession();
    const sessionStartTime = await getSessionStartTime();
    sendResponse({ focusMode, sessionSummary, whitelistedDomains, lastSession, sessionStartTime });
    return true; // Indicates that sendResponse will be called asynchronously
  }
});

// Listen for notifications shown event (for native notifications that might not be caught by content script)
// This listener is now at the top-level scope to ensure it's registered early.
if (chrome.notifications && chrome.notifications.onShown) {
  chrome.notifications.onShown.addListener((notificationId) => {
    // If Focus Mode is ON, cancel any notification that is shown
    getFocusModeState().then(async isFocusModeOn => {
      if (isFocusModeOn) {
        // Try to determine the origin
        const activeTabs = await chrome.tabs.query({ active: true, lastAudible: true });
        let domain = 'unknown';
        if (activeTabs.length > 0 && activeTabs[0].url) {
          try {
            const url = new URL(activeTabs[0].url);
            domain = url.hostname;
          } catch (e) {
            console.warn("Could not parse URL for native notification origin:", activeTabs[0].url);
          }
        }

        const whitelistedDomains = await getWhitelistedDomains();
        if (!whitelistedDomains.includes(domain)) {
          chrome.notifications.clear(notificationId);
          console.log(`Focus Mode Activator: Native notification with ID ${notificationId} cleared.`);

          const result = await chrome.storage.local.get(['sessionSummary']);
          const summary = result.sessionSummary;

          summary.blockedCount++;
          summary.blockedSites[domain] = (summary.blockedSites[domain] || 0) + 1;

          await chrome.storage.local.set({ sessionSummary: summary });
          console.log(`Native notification blocked from (heuristic) ${domain}. Total blocked: ${summary.blockedCount}`);
        } else {
          console.log(`Native notification from whitelisted domain ${domain} allowed.`);
        }
      } // End if (isFocusModeOn)
    });
  });
} else {
  console.warn("chrome.notifications API or onShown event is not available. Native notifications listener not attached.");
}