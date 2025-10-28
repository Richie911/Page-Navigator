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

**CRITICAL FORMATTING RULES:**
- Use ONLY single asterisks (*) for bullet points, with NO leading spaces or indentation
- Use numbered lists (1. 2. 3.) for sequential steps
- Do NOT add extra blank lines or spacing characters
- Do NOT use nested bullets - keep all bullets at the same level
- Example correct format:
  * First item
  * Second item
  * Third item

**Keep your response clear, concise, and actionable.**`;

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

    // Detect if user wants explanation vs navigation
    const explanationKeywords = ['explain', 'what is', 'what are', 'tell me about', 'describe',
                                   'what does', 'how much', 'cost', 'price', 'features',
                                   'difference', 'compare', 'comparison', 'vs', 'versus', 'between'];
    const isExplanationRequest = explanationKeywords.some(keyword => questionLower.includes(keyword));

    // For queries about finding specific content/sections, include ALL headings and links
    const contentSearchKeywords = ['where', 'find', 'locate', 'contact', 'support', 'help'];
    const isContentSearch = contentSearchKeywords.some(keyword => questionLower.includes(keyword)) || isExplanationRequest;

    if (isContentSearch) {
      // Include ALL headings so AI can see what sections exist
      contextPrompt += `**All Headings on This Page:**\n`;
      pageData.headings.forEach(heading => {
        contextPrompt += `- ${heading.level}: "${heading.text}"\n`;
      });
      contextPrompt += `\n`;

      // Include main content preview to help AI understand what's on the page
      contextPrompt += `**Main Content on This Page (preview):**\n`;
      contextPrompt += `${pageData.mainContent.slice(0, 2000)}\n\n`;

      // Include ALL visible links WITH their locations
      contextPrompt += `**All Visible Links with Locations (${pageData.links.length} total):**\n`;
      pageData.links.slice(0, 50).forEach(link => {
        contextPrompt += `- "${link.text}" (located in: ${link.location || 'page'})\n`;
      });
      contextPrompt += `\n`;
    }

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

**CRITICAL Instructions - Answer Based on Current Page Content:**

**STEP 1: Determine Question Type**
- Is the user asking to EXPLAIN/DESCRIBE something? (Keywords: "explain", "what is", "tell me about", "how much", "cost", "features")
- Is the user asking to COMPARE things? (Keywords: "difference", "compare", "vs", "between")
- OR asking WHERE to FIND something? (Keywords: "where", "find", "locate")

**STEP 2: Check Current Page Context**
- Current URL: ${pageData.url}
- Current Page Title: ${pageData.title}
- Does the URL or title indicate the user is ALREADY on the relevant page?
  Example: If URL contains "pricing" and they ask "explain Pro tier", they're ALREADY on pricing page!

**STEP 3: Provide Appropriate Answer**

**IF Explanation/Comparison Request + Content IS On Current Page:**
- EXTRACT and SUMMARIZE the relevant information from "Main Content on This Page" above
- For comparisons: Extract features/prices for BOTH items and present side-by-side
- DO NOT just say "scroll to section X" - actually READ the content and TELL them what it says
- DO NOT tell them to navigate elsewhere - they're already here!

Examples:
- Question: "What is the Pro tier?"
  Answer: "The Pro tier costs $X/month and includes: [list features extracted from content]"

- Question: "What's the difference between Pro and Growth?"
  Answer: "Here's a comparison:

  **Pro Plan:**
  * Feature A
  * Feature B
  * Price: $X/month

  **Growth Plan:**
  * Feature C
  * Feature D
  * Price: $Y/month

  Key differences: [summarize main differences]"

**IF Navigation Request + Content NOT On Current Page:**
- Provide step-by-step navigation instructions
- Tell them WHERE to go and HOW to get there

**IF Navigation Request But Content IS On Current Page:**
- Tell them: "You're already on the [page name] page. Look for [specific heading/section]."
- Point to where on the current page to find it

**CRITICAL: Never tell users to "scroll to" or "look for" sections when they ask for explanations or comparisons. EXTRACT and PRESENT the information directly.**

   **If it's a LINK:**
   - Tell them WHERE the link is located (navbar at top, footer at bottom, sidebar on left/right, or in the main content)
   - Give specific instructions: "Scroll to the top/bottom", "Look in the navigation bar", "Find the [Section Name] section"
   - Tell them WHAT to click: "Click on the '[Exact Link Text]' link"
   - Tell them WHAT will happen: "This will navigate you to the [destination] page" or "This will scroll to the [section] section"

   **If it's a HEADING/SECTION:**
   - Tell them to scroll up or down to find it
   - Specify what to look for: "Look for the heading that says '[Exact Heading Text]'"
   - Describe the location relative to other content if possible

3. **Multiple Options:**
   If there are multiple ways to access the same content (e.g., navbar link AND footer link), provide ALL options:
   - "Option 1: Scroll to the top of the page → Find the navigation bar → Click 'Pricing'"
   - "Option 2: Scroll to the footer at the bottom → Under 'Products' section → Click 'Pricing'"

4. **If Content is NOT Found:**
   - Only then suggest alternatives (search, contact, external pages)
   - Be explicit: "I don't see pricing information on this page. You might need to..."

**Example Good Response:**
"To access pricing information:

**Option 1 (Navbar):**
1. Scroll to the top of the page
2. Look at the navigation bar
3. Click on the 'Pricing' link
4. This will take you to the pricing page

**Option 2 (Footer):**
1. Scroll to the bottom of the page
2. Find the 'Products' section in the footer
3. Click on 'Pricing' under that section"

**Example Bad Response:**
"The Pricing link is visible on this page - look for it." ❌

**Response Requirements:**

**For Explanation/Comparison Questions:**
- EXTRACT the actual information from the "Main Content" section
- SUMMARIZE features, prices, differences
- DO NOT say "scroll to" or "look for" - TELL them the information
- Keep under 250 words

**For Navigation Questions:**
- Use numbered steps (1, 2, 3...)
- Start with WHERE to look (top, bottom, etc.)
- Include WHAT to do (scroll, click, find)
- Quote EXACT text from the lists above
- Keep under 250 words

**REMEMBER: The user is asking YOU to help them understand the content. Don't make them do the work of finding and reading it themselves!**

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
