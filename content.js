// Content script for Page Navigator AI
// Runs on all web pages to extract structure and enable navigation assistance

let floatingButton = null;
let isAnalyzing = false;
let highlightedElements = [];

// Initialize the extension on any page
function init() {
  injectFloatingButton();
  setupMessageListener();
}

// Inject floating AI assistant button
function injectFloatingButton() {
  // Check if button already exists
  if (document.getElementById('page-navigator-ai-button')) {
    return;
  }

  // Create floating button
  floatingButton = document.createElement('button');
  floatingButton.id = 'page-navigator-ai-button';
  floatingButton.className = 'page-nav-ai-floating-btn';
  floatingButton.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/>
    </svg>
  `;
  floatingButton.title = 'Ask AI about this page';
  floatingButton.addEventListener('click', handleButtonClick);

  document.body.appendChild(floatingButton);
}

// Handle floating button click
async function handleButtonClick() {
  if (isAnalyzing) {
    return;
  }

  isAnalyzing = true;
  updateButtonState('analyzing');

  try {
    // Extract page structure and content
    const pageData = extractPageData();

    // Open side panel
    try {
      chrome.runtime.sendMessage({ action: 'openSidePanel' });
    } catch (e) {
      console.error('Failed to open side panel:', e);
    }

    // Set loading state in sidebar
    chrome.storage.local.set({
      currentPageAnalysis: { loading: true },
      currentPageData: pageData
    });

    // Send to background script for AI analysis
    const response = await chrome.runtime.sendMessage({
      action: 'analyzePage',
      data: pageData
    });

    if (response && response.success) {
      // Store results for sidebar
      chrome.storage.local.set({
        currentPageAnalysis: response.results,
        currentPageData: pageData,
        navigationHistory: [] // Reset navigation Q&A history
      });
      showNotification('Page analyzed! Check the side panel', 'success');
    } else {
      const errorMsg = response?.error || response?.results?.error || 'Unknown error';

      if (errorMsg.includes('downloading')) {
        showNotification('AI model is downloading (5-10 min). Check side panel.', 'info');
        chrome.storage.local.set({ currentPageAnalysis: response.results });
      } else {
        showNotification(`Analysis failed: ${errorMsg}`, 'error');
      }
    }

  } catch (error) {
    console.error('Page analysis error:', error);
    if (error.message && error.message.includes('Extension context invalidated')) {
      showNotification('Extension reloaded. Please refresh and try again.', 'error');
    } else {
      showNotification(`Analysis failed: ${error.message}`, 'error');
    }
  } finally {
    updateButtonState('idle');
    isAnalyzing = false;
  }
}

// Extract comprehensive page data for AI analysis
function extractPageData() {
  const pageData = {
    url: window.location.href,
    title: document.title,
    description: '',
    headings: [],
    links: [],
    forms: [],
    buttons: [],
    inputs: [],
    mainContent: '',
    structure: ''
  };

  // Get meta description
  const metaDesc = document.querySelector('meta[name="description"]');
  pageData.description = metaDesc ? metaDesc.getAttribute('content') : '';

  // Extract headings (h1-h6) with hierarchy
  const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
  pageData.headings = Array.from(headings).slice(0, 50).map((h, idx) => ({
    level: h.tagName,
    text: h.textContent.trim().slice(0, 100),
    id: h.id || `heading-${idx}`,
    visible: isElementVisible(h)
  }));

  // Extract visible links with location context
  const links = document.querySelectorAll('a[href]');
  pageData.links = Array.from(links)
    .filter(link => isElementVisible(link) && link.textContent.trim())
    .slice(0, 100)
    .map((link, idx) => ({
      text: link.textContent.trim().slice(0, 100),
      href: link.href,
      id: link.id || `link-${idx}`,
      ariaLabel: link.getAttribute('aria-label'),
      location: getElementLocation(link)
    }));

  // Extract forms with their fields
  const forms = document.querySelectorAll('form');
  pageData.forms = Array.from(forms).slice(0, 10).map((form, idx) => {
    const formFields = Array.from(form.querySelectorAll('input, select, textarea'))
      .filter(field => isElementVisible(field))
      .map((field, fieldIdx) => ({
        type: field.type || field.tagName.toLowerCase(),
        name: field.name,
        id: field.id || `field-${idx}-${fieldIdx}`,
        placeholder: field.placeholder,
        label: getFieldLabel(field),
        required: field.required
      }));

    return {
      id: form.id || `form-${idx}`,
      action: form.action,
      method: form.method,
      fields: formFields
    };
  });

  // Extract buttons
  const buttons = document.querySelectorAll('button, input[type="button"], input[type="submit"]');
  pageData.buttons = Array.from(buttons)
    .filter(btn => isElementVisible(btn))
    .slice(0, 50)
    .map((btn, idx) => ({
      text: btn.textContent.trim() || btn.value || '',
      id: btn.id || `button-${idx}`,
      type: btn.type,
      ariaLabel: btn.getAttribute('aria-label')
    }));

  // Extract main content (try to find main content area)
  const mainElement = document.querySelector('main, article, [role="main"]') || document.body;
  pageData.mainContent = mainElement.textContent.trim().slice(0, 3000); // Limit to 3000 chars

  // Create a simple structure overview
  pageData.structure = `
Page: ${pageData.title}
URL: ${pageData.url}
Headings: ${pageData.headings.length}
Links: ${pageData.links.length}
Forms: ${pageData.forms.length}
Buttons: ${pageData.buttons.length}
  `.trim();

  return pageData;
}

// Helper: Check if element is visible
function isElementVisible(element) {
  if (!element) return false;

  const style = window.getComputedStyle(element);
  return style.display !== 'none' &&
         style.visibility !== 'hidden' &&
         style.opacity !== '0' &&
         element.offsetWidth > 0 &&
         element.offsetHeight > 0;
}

// Helper: Determine element's location on page (navbar, footer, sidebar, main content)
function getElementLocation(element) {
  if (!element) return 'unknown';

  // Check if element is in common semantic containers
  const nav = element.closest('nav, [role="navigation"], header, .navbar, .nav, .menu');
  if (nav) {
    // Check if it's in top portion of page
    const rect = nav.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    if (rect.top < viewportHeight * 0.2) {
      return 'navbar (top of page)';
    }
  }

  const footer = element.closest('footer, [role="contentinfo"], .footer');
  if (footer) return 'footer (bottom of page)';

  const aside = element.closest('aside, [role="complementary"], .sidebar');
  if (aside) return 'sidebar';

  const main = element.closest('main, [role="main"], article, .content, .main-content');
  if (main) return 'main content area';

  // Fallback: determine by vertical position
  const rect = element.getBoundingClientRect();
  const scrollY = window.scrollY || window.pageYOffset;
  const elementY = rect.top + scrollY;
  const pageHeight = document.documentElement.scrollHeight;

  if (elementY < pageHeight * 0.15) return 'top of page';
  if (elementY > pageHeight * 0.85) return 'bottom of page';

  return 'middle of page';
}

// Helper: Get label for form field
function getFieldLabel(field) {
  // Try to find associated label
  if (field.id) {
    const label = document.querySelector(`label[for="${field.id}"]`);
    if (label) return label.textContent.trim();
  }

  // Check if field is inside a label
  const parentLabel = field.closest('label');
  if (parentLabel) return parentLabel.textContent.trim();

  return '';
}

// Update button visual state
function updateButtonState(state) {
  if (!floatingButton) return;

  if (state === 'analyzing') {
    floatingButton.classList.add('analyzing');
    floatingButton.disabled = true;
  } else {
    floatingButton.classList.remove('analyzing');
    floatingButton.disabled = false;
  }
}

// Show notification to user
function showNotification(message, type = 'info') {
  const notification = document.createElement('div');
  notification.className = `page-nav-ai-notification page-nav-ai-${type}`;
  notification.textContent = message;

  document.body.appendChild(notification);

  // Remove after 5 seconds
  setTimeout(() => {
    notification.style.opacity = '0';
    setTimeout(() => notification.remove(), 300);
  }, 5000);
}

// Listen for messages from sidebar (for highlighting elements)
function setupMessageListener() {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'highlightElement') {
      highlightElement(request.elementId, request.elementType);
      sendResponse({ success: true });
    } else if (request.action === 'clearHighlights') {
      clearHighlights();
      sendResponse({ success: true });
    } else if (request.action === 'scrollToElement') {
      scrollToElement(request.elementId);
      sendResponse({ success: true });
    } else if (request.action === 'fillForm') {
      // Future: implement form filling
      sendResponse({ success: false, message: 'Form filling not yet implemented' });
    }
  });
}

// Highlight a specific element on the page
function highlightElement(elementId, elementType) {
  clearHighlights();

  let element = null;

  // Try to find element by ID
  if (elementId.startsWith('heading-') || elementId.startsWith('link-') ||
      elementId.startsWith('button-') || elementId.startsWith('form-')) {
    // Extract index from generated ID
    const parts = elementId.split('-');
    const index = parseInt(parts[parts.length - 1]);

    if (elementType === 'heading') {
      element = document.querySelectorAll('h1, h2, h3, h4, h5, h6')[index];
    } else if (elementType === 'link') {
      element = Array.from(document.querySelectorAll('a[href]'))
        .filter(link => isElementVisible(link))[index];
    } else if (elementType === 'button') {
      element = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"]'))
        .filter(btn => isElementVisible(btn))[index];
    } else if (elementType === 'form') {
      element = document.querySelectorAll('form')[index];
    }
  } else {
    // Try direct ID lookup
    element = document.getElementById(elementId);
  }

  if (element) {
    // Add highlight class
    element.classList.add('page-nav-ai-highlight');
    highlightedElements.push(element);

    // Scroll into view
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // Auto-remove highlight after 5 seconds
    setTimeout(() => {
      element.classList.remove('page-nav-ai-highlight');
    }, 5000);
  }
}

// Scroll to a specific element
function scrollToElement(elementId) {
  const element = document.getElementById(elementId);
  if (element) {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

// Clear all highlights
function clearHighlights() {
  highlightedElements.forEach(el => {
    el.classList.remove('page-nav-ai-highlight');
  });
  highlightedElements = [];
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

// Handle SPA navigation
let lastUrl = location.href;
new MutationObserver(() => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    // Clear previous analysis on navigation
    chrome.storage.local.set({
      currentPageAnalysis: null,
      currentPageData: null
    });
  }
}).observe(document, { subtree: true, childList: true });
