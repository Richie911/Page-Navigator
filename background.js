// Service worker for Page Navigator AI

// Keep service worker alive
let keepAliveInterval;

function startKeepAlive() {
  if (keepAliveInterval) {
    clearInterval(keepAliveInterval);
  }

  // Prevent service worker from being terminated
  keepAliveInterval = setInterval(() => {
    chrome.storage.local.get('keepalive', () => {
      // Keep alive
    });
  }, 20000);
}

startKeepAlive();

chrome.runtime.onInstalled.addListener(() => {
  startKeepAlive();
});

// Handle extension icon click - open side panel
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId });
});

// Listen for messages from content script and sidebar
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'analyzePage') {
    handlePageAnalysis(request.data, sendResponse);
    return true; // Keep channel open for async response
  }

  if (request.action === 'askNavQuestion') {
    handleNavigationQuestion(request.data, sendResponse);
    return true;
  }

  if (request.action === 'openSidePanel') {
    if (sender.tab) {
      chrome.sidePanel.open({ windowId: sender.tab.windowId });
    }
  }

  if (request.action === 'checkAIAvailability') {
    checkAIAPIs().then(sendResponse);
    return true;
  }
});

// Analyze page structure and provide navigation guidance
async function handlePageAnalysis(pageData, sendResponse) {
  try {
    const results = {
      overview: null,
      navigation: null,
      suggestions: null,
      error: null
    };

    // Check if AI APIs are available
    const hasAI = typeof ai !== 'undefined';
    const hasLanguageModel = typeof LanguageModel !== 'undefined';

    if (!hasAI && !hasLanguageModel) {
      throw new Error('Chrome AI APIs not available. Please enable chrome://flags/#prompt-api-for-gemini-nano-multimodal-input');
    }

    const languageModelAPI = hasLanguageModel ? LanguageModel : ai.languageModel;
    const promptAvailability = await languageModelAPI.availability();

    if (promptAvailability === 'available' || promptAvailability === 'downloadable') {
      if (promptAvailability === 'downloadable') {
        results.error = 'AI model is downloading for the first time. This may take 5-10 minutes. Please check back later.';

        // Trigger download in background
        try {
          languageModelAPI.create().then(session => {
            session.destroy();
          }).catch(() => {});
        } catch (e) {}

        sendResponse({ success: false, results });
        return;
      }

      // Create AI session for page analysis
      const session = await languageModelAPI.create();

      // Create comprehensive analysis prompt
      const analysisPrompt = `You are an expert web navigation assistant. Analyze this webpage and help users understand how to navigate and interact with it.

**Page Information:**
Title: ${pageData.title}
URL: ${pageData.url}
Description: ${pageData.description || 'No description'}

**Page Structure:**
- Headings (${pageData.headings.length}): ${pageData.headings.slice(0, 10).map(h => `${h.level}: ${h.text}`).join(', ')}
- Links (${pageData.links.length}): ${pageData.links.slice(0, 10).map(l => l.text).join(', ')}
- Forms (${pageData.forms.length}): ${pageData.forms.map((f, i) => `Form ${i + 1} with ${f.fields.length} fields`).join(', ')}
- Buttons (${pageData.buttons.length}): ${pageData.buttons.slice(0, 10).map(b => b.text).join(', ')}

**Main Content Preview:**
${pageData.mainContent.slice(0, 1500)}

---

**Please provide a structured analysis in the following format:**

## Page Overview
*In 2-3 sentences, explain what this page is about and its primary purpose.*

## Key Sections and Navigation
*List the main sections of this page based on the headings. For each section, briefly describe what it contains and how to access it.*

## Interactive Elements
*Describe the main interactive elements:*
- **Forms**: What forms are available and what they're for
- **Buttons**: Key action buttons and what they do
- **Links**: Important navigation links and where they lead

## How to Navigate This Page
*Provide step-by-step guidance on how to:*
1. Find specific information on this page
2. Use the main features or complete common tasks
3. Navigate to related pages or sections

## Tips and Recommendations
*Provide helpful tips for using this page effectively, including any shortcuts or best practices.*

**Keep your response clear, concise, and actionable. Use bullet points and numbered lists for readability.**`;

      results.navigation = await session.prompt(analysisPrompt);
      session.destroy();

    } else if (promptAvailability === 'downloading') {
      results.error = 'AI model is downloading. This may take 5-10 minutes. Please wait and try again.';
    } else {
      results.error = `AI not ready. Status: ${promptAvailability}`;
    }

    // Try to use Summarizer for quick overview
    const summarizerAPI = typeof Summarizer !== 'undefined' ? Summarizer : (hasAI ? ai.summarizer : null);

    if (summarizerAPI) {
      const summarizerAvailability = await summarizerAPI.availability();

      if (summarizerAvailability === 'available' || summarizerAvailability === 'downloadable') {
        const summarizer = await summarizerAPI.create({
          type: 'key-points',
          format: 'markdown',
          length: 'short'
        });

        const summaryText = `${pageData.title}\n\n${pageData.description}\n\nMain content:\n${pageData.mainContent.slice(0, 2000)}`;
        results.overview = await summarizer.summarize(summaryText);
        summarizer.destroy();
      }
    }

    sendResponse({ success: true, results });
  } catch (error) {
    console.error('Page analysis error:', error);
    sendResponse({
      success: false,
      error: error.message,
      results: { error: error.message }
    });
  }
}

// Handle navigation questions from user
async function handleNavigationQuestion(data, sendResponse) {
  try {
    const { question, pageData, analysis, history } = data;

    // Check if AI APIs are available
    const hasAI = typeof ai !== 'undefined';
    const hasLanguageModel = typeof LanguageModel !== 'undefined';

    if (!hasAI && !hasLanguageModel) {
      throw new Error('Chrome AI APIs not available');
    }

    const languageModelAPI = hasLanguageModel ? LanguageModel : ai.languageModel;
    const promptAvailability = await languageModelAPI.availability();

    if (promptAvailability !== 'available') {
      throw new Error(`AI not ready. Status: ${promptAvailability}`);
    }

    // Build context-aware prompt for navigation assistance
    let contextPrompt = `You are an expert web navigation assistant. You previously analyzed a webpage and now the user has a question about navigating or interacting with it.

**Current Page:**
Title: ${pageData.title}
URL: ${pageData.url}

**Available Elements:**
- ${pageData.headings.length} headings
- ${pageData.links.length} links
- ${pageData.forms.length} forms
- ${pageData.buttons.length} buttons

**Your Previous Analysis Summary:**
${analysis ? analysis.substring(0, 1000) : 'No previous analysis available'}

`;

    // Add conversation history for context
    if (history && history.length > 0) {
      contextPrompt += `**Recent Conversation:**\n`;
      history.slice(-3).forEach((qa, idx) => {
        contextPrompt += `Q${idx + 1}: ${qa.question}\nA${idx + 1}: ${qa.answer.substring(0, 200)}\n\n`;
      });
    }

    // Add information about specific elements if question seems to reference them
    const questionLower = question.toLowerCase();
    if (questionLower.includes('form') && pageData.forms.length > 0) {
      contextPrompt += `**Forms on this page:**\n`;
      pageData.forms.forEach((form, idx) => {
        contextPrompt += `Form ${idx + 1}: ${form.fields.length} fields\n`;
        form.fields.forEach(field => {
          contextPrompt += `  - ${field.label || field.name || field.type}: ${field.type}\n`;
        });
      });
    }

    if (questionLower.includes('link') || questionLower.includes('navigate')) {
      contextPrompt += `**Key Links:**\n`;
      pageData.links.slice(0, 20).forEach(link => {
        contextPrompt += `- ${link.text}: ${link.href}\n`;
      });
    }

    if (questionLower.includes('button') || questionLower.includes('click')) {
      contextPrompt += `**Buttons:**\n`;
      pageData.buttons.slice(0, 20).forEach(btn => {
        contextPrompt += `- ${btn.text} (${btn.type})\n`;
      });
    }

    contextPrompt += `\n**User Question:**
${question}

**Instructions:**
Provide a clear, helpful answer that helps the user navigate or interact with this page.

If the question is about:
- **Finding something**: Explain where to look and which section/heading to navigate to
- **Filling a form**: Describe the form fields and what information is needed
- **Clicking a button**: Explain what the button does and where to find it
- **Navigating**: Provide step-by-step navigation instructions
- **Understanding content**: Explain what the content means and how to use it

Be specific and reference actual elements from the page (e.g., "Click the 'Submit' button" or "Navigate to the 'Contact Us' section").

Keep your answer under 300 words and use bullet points or numbered steps when appropriate.

Your answer:`;

    // Create AI session and get answer
    const session = await languageModelAPI.create();
    const answer = await session.prompt(contextPrompt);
    session.destroy();

    sendResponse({ success: true, answer: answer });

  } catch (error) {
    console.error('Navigation question error:', error);
    sendResponse({
      success: false,
      error: error.message
    });
  }
}

// Check AI API availability
async function checkAIAPIs() {
  try {
    const hasAI = typeof ai !== 'undefined';
    const hasLanguageModel = typeof LanguageModel !== 'undefined';
    const hasSummarizer = typeof Summarizer !== 'undefined';

    if (!hasAI && !hasLanguageModel) {
      return {
        promptAPI: 'unavailable',
        summarizerAPI: 'unavailable',
        ready: false,
        error: 'Chrome AI APIs not available. Please enable chrome://flags/#prompt-api-for-gemini-nano-multimodal-input and relaunch Chrome.'
      };
    }

    const languageModelAPI = hasLanguageModel ? LanguageModel : ai.languageModel;
    const summarizerAPI = hasSummarizer ? Summarizer : (hasAI ? ai.summarizer : null);

    const promptAvailable = await languageModelAPI.availability();
    const summarizerAvailable = summarizerAPI ? await summarizerAPI.availability() : 'unavailable';

    return {
      promptAPI: promptAvailable,
      summarizerAPI: summarizerAvailable,
      ready: promptAvailable === 'available' || summarizerAvailable === 'available' ||
             promptAvailable === 'downloadable' || summarizerAvailable === 'downloadable',
      downloading: promptAvailable === 'downloading' || summarizerAvailable === 'downloading'
    };
  } catch (error) {
    return {
      promptAPI: 'unavailable',
      summarizerAPI: 'unavailable',
      ready: false,
      error: error.message
    };
  }
}
