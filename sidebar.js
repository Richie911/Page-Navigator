// Sidebar script for Page Navigator AI

const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const apiStatus = document.getElementById('apiStatus');
const content = document.getElementById('content');

// Navigation Q&A elements
const navQASection = document.getElementById('navQASection');
const navQAHeader = document.getElementById('navQAHeader');
const navQAToggle = document.getElementById('navQAToggle');
const navQAContent = document.getElementById('navQAContent');
const navQAThread = document.getElementById('navQAThread');
const navQATextarea = document.getElementById('navQATextarea');
const navQACharCount = document.getElementById('navQACharCount');
const navQAButton = document.getElementById('navQAButton');
const quickSuggestions = document.getElementById('quickSuggestions');

// Store current page data and conversation
let currentPageData = null;
let currentAnalysis = null;
let navigationHistory = [];

// Check AI API availability on load
checkAPIStatus();

// Listen for updates from content script
chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.currentPageAnalysis) {
    displayAnalysis(changes.currentPageAnalysis.newValue);
  }
  if (changes.currentPageData) {
    currentPageData = changes.currentPageData.newValue;
  }
  if (changes.navigationHistory) {
    navigationHistory = changes.navigationHistory.newValue || [];
    renderNavigationHistory();
  }
});

// Load existing analysis and page data if available
chrome.storage.local.get(['currentPageAnalysis', 'currentPageData', 'navigationHistory'], (result) => {
  if (result.currentPageAnalysis) {
    displayAnalysis(result.currentPageAnalysis);
  }
  if (result.currentPageData) {
    currentPageData = result.currentPageData;
  }
  if (result.navigationHistory) {
    navigationHistory = result.navigationHistory || [];
    renderNavigationHistory();
  }
});

// Event Listeners
navQAHeader.addEventListener('click', toggleNavQASection);
navQATextarea.addEventListener('input', updateCharCount);
navQAButton.addEventListener('click', askNavigationQuestion);
navQATextarea.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) {
    askNavigationQuestion();
  }
});

// Quick suggestion chips
quickSuggestions.addEventListener('click', (e) => {
  if (e.target.classList.contains('suggestion-chip')) {
    const question = e.target.getAttribute('data-question');
    if (question.includes('[specific thing]')) {
      // Focus on textarea for user to specify
      navQATextarea.value = question;
      navQATextarea.focus();
      navQATextarea.setSelectionRange(question.indexOf('['), question.indexOf(']') + 1);
    } else {
      navQATextarea.value = question;
      askNavigationQuestion();
    }
  }
});

async function checkAPIStatus() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'checkAIAvailability' });

    let statusHTML = '';

    // Prompt API status
    if (response.promptAPI === 'available') {
      statusHTML += '<span style="color: #28a745;">✓ AI Ready</span> ';
    } else if (response.promptAPI === 'downloadable') {
      statusHTML += '<span style="color: #ffc107;">⏳ AI (ready to download)</span> ';
    } else if (response.promptAPI === 'downloading') {
      statusHTML += '<span style="color: #ffc107;">⏳ AI (downloading...)</span> ';
    } else {
      statusHTML += '<span style="color: #dc3545;">✗ AI (unavailable)</span> ';
    }

    // Summarizer API status
    if (response.summarizerAPI === 'available') {
      statusHTML += '<span style="color: #28a745;">✓ Summarizer</span>';
    } else if (response.summarizerAPI === 'downloadable') {
      statusHTML += '<span style="color: #ffc107;">⏳ Summarizer</span>';
    }

    apiStatus.innerHTML = statusHTML;

    if (!response.ready && response.error && !response.downloading) {
      showError(response.error);
    }
  } catch (error) {
    apiStatus.innerHTML = '<span style="color: #dc3545;">Unable to check AI status</span>';
  }
}

function displayAnalysis(results) {
  // Check for loading state
  if (results && results.loading) {
    showLoading();
    return;
  }

  if (results && results.error) {
    if (results.error.includes('downloading')) {
      showDownloadMessage(results.error);
    } else {
      showError(results.error);
    }
    return;
  }

  statusDot.classList.remove('loading', 'error');
  statusText.textContent = 'Page Analyzed';

  // Store current analysis for Q&A
  currentAnalysis = results;

  let html = '';

  // Display Overview (if available)
  if (results.overview) {
    html += `
      <div class="section">
        <h2>📋 Quick Overview</h2>
        <div class="section-content">${formatMarkdown(results.overview)}</div>
      </div>
    `;
  }

  // Display Navigation Guide (main analysis)
  if (results.navigation) {
    html += `
      <div class="section">
        <h2>🧭 Navigation Guide</h2>
        <div class="section-content">${formatMarkdown(results.navigation)}</div>
      </div>
    `;
  }

  if (!html) {
    html = `
      <div class="empty-state">
        <h3>No results available</h3>
        <p>The AI analysis did not return any results. Please try again.</p>
      </div>
    `;
  }

  content.innerHTML = html;

  // Show Q&A section after successful analysis
  if (results.navigation) {
    navQASection.style.display = 'block';

    // Update quick suggestions based on page data
    updateQuickSuggestions();
  }
}

function updateQuickSuggestions() {
  if (!currentPageData) return;

  const suggestions = [];

  // Generic navigation question
  suggestions.push({
    text: 'How do I navigate?',
    question: 'How do I navigate this page?'
  });

  // Form-related if forms exist
  if (currentPageData.forms && currentPageData.forms.length > 0) {
    suggestions.push({
      text: 'How to fill form?',
      question: 'How do I fill out the form on this page?'
    });
  }

  // Button-related
  if (currentPageData.buttons && currentPageData.buttons.length > 0) {
    suggestions.push({
      text: 'What do buttons do?',
      question: 'What do the main buttons on this page do?'
    });
  }

  // Links/sections
  if (currentPageData.headings && currentPageData.headings.length > 0) {
    suggestions.push({
      text: 'Main sections?',
      question: 'What are the main sections of this page?'
    });
  }

  // Render suggestions
  quickSuggestions.innerHTML = suggestions.map(s =>
    `<button class="suggestion-chip" data-question="${escapeHtml(s.question)}">${escapeHtml(s.text)}</button>`
  ).join('');
}

function formatMarkdown(text) {
  if (!text) return '';

  // Clean up the text first
  let cleaned = text
    // Remove lines that are only whitespace
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .join('\n');

  const escaped = escapeHtml(cleaned);

  let formatted = escaped
    // Code blocks
    .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
    // Inline code
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Headers
    .replace(/^## (.+)$/gm, '<h3>$1</h3>')
    .replace(/^### (.+)$/gm, '<h3 style="font-size: 14px;">$1</h3>')
    // Bold (before italic to avoid conflicts)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    // Numbered lists (before bullet points)
    .replace(/^(\d+)\.\s+(.+)$/gm, '<li style="margin-left: 20px; list-style-type: decimal;">$2</li>')
    // Bullet points - * - or •
    .replace(/^[\*•\-]\s+(.+)$/gm, '<li style="margin-left: 20px;">$1</li>')
    // Italic (after lists to avoid conflicts with *)
    .replace(/\b_(.+?)_\b/g, '<em>$1</em>')
    .replace(/\b\*(.+?)\*\b/g, '<em>$1</em>');

  // Wrap consecutive <li> in lists
  formatted = formatted.replace(/(<li[^>]*list-style-type: decimal;[^>]*>.*?<\/li>\s*)+/gs, '<ol>$&</ol>');
  formatted = formatted.replace(/(<li(?![^>]*list-style-type)[^>]*>.*?<\/li>\s*)+/gs, '<ul>$&</ul>');

  return formatted;
}

function showDownloadMessage(message) {
  statusDot.classList.add('loading');
  statusDot.classList.remove('error');
  statusText.textContent = 'Downloading AI Model...';

  content.innerHTML = `
    <div class="section" style="background: linear-gradient(135deg, #fff3cd 0%, #ffe8a1 100%); border-left: 4px solid #ffc107;">
      <h2 style="font-size: 15px; margin-bottom: 10px;">⏳ First-Time Setup</h2>

      <div style="background: white; padding: 12px; border-radius: 6px; margin-bottom: 10px;">
        <p style="font-size: 13px; margin: 0 0 6px 0; font-weight: 500;">
          AI model is downloading (5-10 minutes)
        </p>
        <p style="font-size: 12px; margin: 0; color: #666;">
          The AI model (~3GB) is being downloaded. This is a one-time process.
        </p>
      </div>

      <div style="font-size: 12px; color: #856404; line-height: 1.6;">
        <div>✓ Download runs in background</div>
        <div>✓ Safe to close this tab</div>
        <div>✓ Auto-checking every 30 seconds</div>
      </div>
    </div>
  `;

  // Auto-check status
  const checkInterval = setInterval(async () => {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'checkAIAvailability' });
      if (response.promptAPI === 'available') {
        clearInterval(checkInterval);
        content.innerHTML = `
          <div class="section" style="background: #d4edda; border-left: 4px solid #28a745;">
            <h2>✅ Download Complete!</h2>
            <p style="font-size: 14px; color: #155724;">
              The AI model is ready. Click the floating button to analyze pages!
            </p>
          </div>
        `;
        statusDot.classList.remove('loading');
        statusText.textContent = 'Ready';
      }
    } catch (e) {
      // Silent fail
    }
  }, 30000);
}

function showError(message) {
  statusDot.classList.add('error');
  statusDot.classList.remove('loading');
  statusText.textContent = 'Error';

  content.innerHTML = `
    <div class="error-message">
      <strong>Error:</strong> ${escapeHtml(message)}
    </div>
    <div class="empty-state">
      <p>Please try again or check the console for details.</p>
    </div>
  `;
}

function showLoading() {
  statusDot.classList.add('loading');
  statusDot.classList.remove('error');
  statusText.textContent = 'Analyzing Page...';

  content.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <p>AI is analyzing the page structure...</p>
    </div>
  `;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Navigation Q&A Functions
function toggleNavQASection() {
  navQAContent.classList.toggle('hidden');
  navQAToggle.classList.toggle('collapsed');
}

function updateCharCount() {
  const length = navQATextarea.value.length;
  navQACharCount.textContent = `${length} / 500`;
  if (length > 500) {
    navQACharCount.classList.add('over-limit');
  } else {
    navQACharCount.classList.remove('over-limit');
  }
}

async function askNavigationQuestion() {
  const question = navQATextarea.value.trim();

  if (!question || question.length === 0) {
    return;
  }

  if (question.length > 500) {
    showError('Question is too long. Please keep it under 500 characters.');
    return;
  }

  if (!currentPageData || !currentAnalysis) {
    showError('No page data available. Please analyze a page first.');
    return;
  }

  // Disable input while processing
  navQATextarea.disabled = true;
  navQAButton.disabled = true;

  // Show loading indicator
  const loadingId = showNavQALoading();

  try {
    // Send question to background script
    const response = await chrome.runtime.sendMessage({
      action: 'askNavQuestion',
      data: {
        question: question,
        pageData: currentPageData,
        analysis: currentAnalysis.navigation,
        history: navigationHistory.slice(-3) // Last 3 Q&As
      }
    });

    // Remove loading indicator
    removeNavQALoading(loadingId);

    if (response && response.success) {
      // Add to history
      navigationHistory.push({
        question: question,
        answer: response.answer,
        timestamp: Date.now()
      });

      // Save to storage
      chrome.storage.local.set({ navigationHistory: navigationHistory });

      // Render new Q&A
      renderNavigationHistory();

      // Clear textarea
      navQATextarea.value = '';
      updateCharCount();

      // Scroll to bottom
      navQAThread.scrollTop = navQAThread.scrollHeight;
    } else {
      showError(response?.error || 'Failed to get answer from AI');
    }
  } catch (error) {
    removeNavQALoading(loadingId);
    showError(`Error: ${error.message}`);
  } finally {
    navQATextarea.disabled = false;
    navQAButton.disabled = false;
    navQATextarea.focus();
  }
}

function renderNavigationHistory() {
  if (!navigationHistory || navigationHistory.length === 0) {
    navQAThread.innerHTML = `
      <div class="nav-qa-empty-state">
        Ask me anything about navigating this page! I can help you find sections, fill forms, locate buttons, and understand the page structure.
      </div>
    `;
    return;
  }

  let html = '';
  navigationHistory.forEach((qa) => {
    html += `
      <div class="nav-qa-message nav-qa-question">
        <div class="nav-qa-question-label">Your Question</div>
        <div class="nav-qa-question-text">${escapeHtml(qa.question)}</div>
      </div>
      <div class="nav-qa-message nav-qa-answer">
        <div class="nav-qa-answer-label">AI Navigation Guide</div>
        <div class="nav-qa-answer-text">${formatMarkdown(qa.answer)}</div>
      </div>
    `;
  });

  navQAThread.innerHTML = html;
}

function showNavQALoading() {
  const loadingId = `nav-qa-loading-${Date.now()}`;
  const loadingHTML = `
    <div class="nav-qa-loading" id="${loadingId}">
      <div class="nav-qa-spinner"></div>
      <span>AI is analyzing...</span>
    </div>
  `;
  navQAThread.insertAdjacentHTML('beforeend', loadingHTML);
  navQAThread.scrollTop = navQAThread.scrollHeight;
  return loadingId;
}

function removeNavQALoading(loadingId) {
  const loadingEl = document.getElementById(loadingId);
  if (loadingEl) {
    loadingEl.remove();
  }
}
