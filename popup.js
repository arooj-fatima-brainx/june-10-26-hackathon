document.addEventListener('DOMContentLoaded', async () => {
  const statusText = document.getElementById('status-text');
  
  const viewOn = document.getElementById('view-on');
  const blockedCountLive = document.getElementById('blocked-count-live');
  const sessionStartTimeSpan = document.getElementById('session-start-time');
  const toggleButtonOn = document.getElementById('toggle-button-on');

  const viewOff = document.getElementById('view-off');
  const toggleButtonOff = document.getElementById('toggle-button-off');
  const lastSessionSummaryDiv = document.getElementById('last-session-summary');
  const lastBlockedTotalSpan = document.getElementById('last-blocked-total');
  const lastBlockedSitesList = document.getElementById('last-blocked-sites-list');
  
  const newWhitelistDomainInput = document.getElementById('new-whitelist-domain');
  const addWhitelistDomainButton = document.getElementById('add-whitelist-domain');
  const whitelistedDomainsList = document.getElementById('whitelisted-domains-list');

  const optionsButton = document.getElementById('options-button');

  // Helper to format time
  function formatTime(timestamp) {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // Function to load and display whitelisted domains
  async function loadWhitelistedDomains(whitelistedDomains) {
    whitelistedDomainsList.innerHTML = ''; // Clear current list

    if (whitelistedDomains.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'No domains whitelisted yet.';
      whitelistedDomainsList.appendChild(li);
    } else {
      whitelistedDomains.forEach(domain => {
        const li = document.createElement('li');
        li.textContent = domain;
        const removeButton = document.createElement('button');
        removeButton.textContent = '×'; // Using a common 'x' character for close
        removeButton.className = 'remove-button';
        removeButton.addEventListener('click', () => {
          chrome.runtime.sendMessage({ type: "removeWhitelistedDomain", domain: domain });
        });
        li.appendChild(removeButton);
        whitelistedDomainsList.appendChild(li);
      });
    }
  }

  // Function to update the popup UI
  async function updatePopupUI() {
    const response = await chrome.runtime.sendMessage({ type: "getStatus" });
    const { focusMode, sessionSummary, lastSession, sessionStartTime, whitelistedDomains } = response;

    // Reset visibility
    viewOn.style.display = 'none';
    viewOff.style.display = 'none';
    lastSessionSummaryDiv.style.display = 'none';

    if (focusMode) { // View A: Focus Mode is ON
      statusText.textContent = "Focus Mode: ON";
      statusText.style.color = '#dc3545'; // Red for ON status
      viewOn.style.display = 'block';

      blockedCountLive.textContent = sessionSummary.blockedCount;
      sessionStartTimeSpan.textContent = formatTime(sessionStartTime);

    } else { // View B or C: Focus Mode is OFF
      statusText.textContent = "Focus Mode: OFF";
      statusText.style.color = '#28a745'; // Green for OFF status
      viewOff.style.display = 'block';

      if (lastSession && lastSession.blockedCount > 0) { // View B: Last session summary exists
        lastSessionSummaryDiv.style.display = 'block';
        lastBlockedTotalSpan.textContent = lastSession.blockedCount;
        lastBlockedSitesList.innerHTML = ''; // Clear previous list

        // Sort sites by blocked count (highest to lowest)
        const sortedSites = Object.entries(lastSession.blockedSites).sort(([, countA], [, countB]) => countB - countA);

        sortedSites.forEach(([site, count]) => {
          const li = document.createElement('li');
          li.textContent = `${site}: ${count} times`;
          lastBlockedSitesList.appendChild(li);
        });
      }
      // If lastSession is null or has 0 blockedCount, it's View C and summary remains hidden
    }
    // Always load whitelist, regardless of Focus Mode status
    loadWhitelistedDomains(whitelistedDomains);
  }

  // Initial UI update
  updatePopupUI();

  // Listen for storage changes to update UI dynamically
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && (changes.focusMode || changes.sessionSummary || changes.lastSession || changes.sessionStartTime || changes.whitelistedDomains)) {
      updatePopupUI();
    }
  });

  // Handle toggle button clicks
  toggleButtonOn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: "toggleFocusMode" });
  });

  toggleButtonOff.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: "toggleFocusMode" });
  });

  // Handle add whitelist domain button click
  addWhitelistDomainButton.addEventListener('click', () => {
    const domain = newWhitelistDomainInput.value.trim();
    if (domain) {
      chrome.runtime.sendMessage({ type: "addWhitelistedDomain", domain: domain });
      newWhitelistDomainInput.value = ''; // Clear input
    }
  });

  // Handle options button click
  optionsButton.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
});