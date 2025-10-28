# 🧭 Page Navigator AI

An intelligent Chrome extension that helps you navigate and interact with any webpage using Chrome's built-in AI. Get instant guidance on page structure, find elements, understand forms, and learn how to navigate complex websites with ease.

## ✨ Features

- **🔍 Smart Page Analysis**: AI analyzes page structure, headings, links, forms, and interactive elements
- **💬 Interactive Q&A**: Ask questions about how to navigate the page and get instant AI-powered answers
- **🎯 Element Highlighting**: AI can guide you to specific elements on the page
- **📋 Navigation Guides**: Get step-by-step instructions for common tasks
- **🚀 Works on Any Website**: Analyzes and helps navigate any webpage
- **🔒 Privacy-First**: Uses Chrome's built-in AI (runs locally on your device)

## 🎯 Use Cases

- **Complex Websites**: Understand how to navigate unfamiliar or complex websites
- **Form Filling**: Get guidance on filling out forms correctly
- **Finding Information**: Quickly locate specific content or sections
- **Accessibility**: Help users understand page structure and navigation
- **Learning**: Understand web design patterns and page organization

## 📋 Requirements

- **Chrome Browser**: Version 128+ (Chrome Canary/Dev recommended)
- **Built-in AI Enabled**: Chrome's Gemini Nano AI model
- **Supported Platforms**: Windows, macOS, Linux

## 🚀 Installation

### Step 1: Enable Chrome Built-in AI

1. Open Chrome and navigate to: `chrome://flags/#optimization-guide-on-device-model`
2. Select **"Enabled BypassPerfRequirement"**
3. Navigate to: `chrome://flags/#prompt-api-for-gemini-nano`
4. Select **"Enabled"**
5. Restart Chrome

### Step 2: Generate Extension Icons

1. Open `create_icons.html` in your browser
2. Click "Generate Icons" (they generate automatically)
3. Download each icon (icon16.png, icon48.png, icon128.png)
4. Save them in the `icons/` folder

Alternatively, use your own icons (any PNG images in 16x16, 48x48, and 128x128 sizes).

### Step 3: Load the Extension

1. Open Chrome and navigate to: `chrome://extensions/`
2. Enable **"Developer mode"** (toggle in top-right corner)
3. Click **"Load unpacked"**
4. Select the `page-navigator-ai` folder
5. The extension is now installed!

### Step 4: Wait for AI Model Download (First Time Only)

- The first time you use the extension, Chrome will download the AI model (~3GB)
- This takes 5-10 minutes and happens automatically in the background
- You can check the status in the extension's side panel
- This is a one-time download

## 📖 How to Use

### Basic Usage

1. **Navigate to any webpage** you want to analyze
2. **Click the floating AI button** (blue circle in bottom-right corner)
   - Or click the extension icon in the toolbar
3. **View the analysis** in the side panel that opens
4. **Ask questions** about navigating the page in the Q&A section

### Example Questions

- "How do I navigate this page?"
- "What are the main sections?"
- "How do I fill out the form?"
- "Where can I find the contact information?"
- "What do the buttons on this page do?"
- "How do I submit my information?"

### Features in Detail

#### 📊 Page Overview
- Quick summary of the page's purpose and content
- Generated using Chrome's Summarizer API

#### 🧭 Navigation Guide
- Detailed breakdown of page sections
- Interactive elements (forms, buttons, links)
- Step-by-step navigation instructions
- Tips and recommendations

#### 💬 Ask Questions
- Interactive Q&A about the current page
- Context-aware answers based on page structure
- Quick suggestion chips for common questions
- Conversation history maintained per page

## 🛠️ Technical Details

### Architecture

```
page-navigator-ai/
├── manifest.json          # Extension configuration
├── background.js          # Service worker (AI processing)
├── content.js            # Page content extraction
├── sidebar.html          # Side panel UI
├── sidebar.js            # Side panel logic
├── styles.css            # Content script styles
├── icons/                # Extension icons
└── create_icons.html     # Icon generator utility
```

### Chrome APIs Used

- **Prompt API**: Main AI analysis and Q&A
- **Summarizer API**: Quick page overviews
- **Side Panel API**: Results display
- **Storage API**: Cache analysis and conversation history
- **Scripting API**: Dynamic page interaction
- **Runtime API**: Message passing between components

### Privacy & Security

- ✅ All AI processing happens **locally on your device**
- ✅ No data sent to external servers
- ✅ No tracking or analytics
- ✅ Open source and auditable
- ✅ Respects page content and user privacy

## 🎨 Customization

### Modify Prompts

Edit `background.js` to customize AI prompts:
- **analysisPrompt**: Controls page analysis output format
- **navigationQuestion context**: Controls Q&A responses

### Styling

Edit `styles.css` to customize the floating button and highlights:
- Change button position, size, colors
- Modify highlight styles and animations
- Adjust notification appearance

### Features

Extend functionality in `content.js`:
- Add element clicking capabilities
- Implement form auto-fill (currently placeholder)
- Add screenshot capabilities
- Implement scroll automation

## 🐛 Troubleshooting

### AI Not Available

**Error**: "Chrome AI APIs not available"

**Solution**:
1. Ensure you're using Chrome 128+ (Canary/Dev recommended)
2. Enable flags: `chrome://flags/#prompt-api-for-gemini-nano`
3. Restart Chrome completely
4. Check: Open DevTools Console and type `await ai.languageModel.availability()`

### Model Downloading

**Error**: "AI model is downloading..."

**Solution**:
- Wait 5-10 minutes for first-time download
- Ensure stable internet connection
- Keep Chrome open during download
- Check `chrome://components/` for "Optimization Guide On Device Model"

### Extension Not Working

**Error**: Floating button doesn't appear or analysis fails

**Solution**:
1. Refresh the webpage
2. Reload the extension in `chrome://extensions/`
3. Check browser console for errors (F12)
4. Ensure content scripts are allowed on the page

### Side Panel Not Opening

**Error**: Side panel doesn't open when clicking button

**Solution**:
1. Click the extension icon in the toolbar manually
2. Check Chrome version (need 114+ for side panel API)
3. Reload extension

## 🔄 Comparison with CodeReview AI

This extension is inspired by and adapted from **CodeReview AI**. Here's what's different:

| Feature | CodeReview AI | Page Navigator AI |
|---------|--------------|-------------------|
| **Target** | GitHub/GitLab PRs | Any webpage |
| **Purpose** | Code review | Page navigation |
| **Content** | Code diffs | Page structure |
| **Analysis** | Security, bugs, quality | Navigation, forms, sections |
| **Scope** | Specific platforms | Universal |

### Key Adaptations

- ✅ Works on all websites (not just code platforms)
- ✅ Extracts general page structure (headings, forms, links)
- ✅ Provides navigation guidance instead of code review
- ✅ Floating button instead of injected into page UI
- ✅ Focus on user guidance and accessibility

## 🚧 Future Enhancements

### Planned Features

- [ ] **Form Auto-Fill**: AI-powered form completion
- [ ] **Click Automation**: Execute actions based on AI instructions
- [ ] **Multi-step Navigation**: Guide users through complex workflows
- [ ] **Page Comparison**: Compare different pages or versions
- [ ] **Bookmark Integration**: Save navigation guides
- [ ] **Voice Commands**: Voice-based navigation assistance
- [ ] **Screenshot Analysis**: Analyze page visually
- [ ] **Accessibility Score**: Rate page accessibility

### Implementation Ideas

```javascript
// Form filling (future feature)
async function fillForm(formData) {
  const form = document.getElementById(formData.formId);
  formData.fields.forEach(field => {
    const element = document.getElementById(field.id);
    if (element) {
      element.value = field.value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
}

// Click automation (future feature)
async function performClick(elementId) {
  const element = document.getElementById(elementId);
  if (element) {
    element.scrollIntoView({ behavior: 'smooth' });
    setTimeout(() => element.click(), 500);
  }
}
```

## 📝 License

MIT License - Feel free to use, modify, and distribute.

## 🤝 Contributing

Contributions are welcome! To contribute:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📞 Support

- **Issues**: Report bugs or request features
- **Discussions**: Ask questions or share ideas
- **Documentation**: Check Chrome AI documentation

## 🙏 Acknowledgments

- Inspired by **CodeReview AI** extension
- Built with **Chrome Built-in AI** (Gemini Nano)
- Uses **Manifest V3** best practices

## ⚠️ Disclaimer

This extension is experimental and uses Chrome's experimental AI features. Performance and availability may vary based on:
- Chrome version and channel (Canary/Dev/Stable)
- Device capabilities and performance
- AI model availability in your region

---

**Made with ❤️ for better web navigation**

*Last updated: 2025*
