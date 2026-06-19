/* BigQuery Release Notes Broadcaster - App Logic */

document.addEventListener('DOMContentLoaded', () => {
    // State management
    let releaseNotesData = []; // Raw entries from API
    let parsedUpdates = [];    // Flat list of individual updates
    let activeFilter = 'all';
    let searchQuery = '';

    // Cache elements
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshIcon = document.getElementById('refresh-icon');
    const statusContainer = document.getElementById('status-container');
    const statusText = document.getElementById('status-text');
    const btnExportCsv = document.getElementById('btn-export-csv');
    
    const valTotalDays = document.getElementById('val-total-days');
    const valTotalUpdates = document.getElementById('val-total-updates');
    const valLatestDate = document.getElementById('val-latest-date');
    
    const searchInput = document.getElementById('search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const filterButtons = document.querySelectorAll('.filter-btn');
    
    const loadingContainer = document.getElementById('loading-container');
    const errorContainer = document.getElementById('error-container');
    const errorMessage = document.getElementById('error-message');
    const notesList = document.getElementById('notes-list');
    const emptyContainer = document.getElementById('empty-container');
    const btnRetry = document.getElementById('btn-retry');
    
    // Modal elements
    const tweetModal = document.getElementById('tweet-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const previewTitle = document.getElementById('preview-title');
    const previewUrl = document.getElementById('preview-url');
    const charCountEl = document.getElementById('char-count');
    const charProgressCircle = document.getElementById('char-progress-circle');
    const btnCopyTweet = document.getElementById('btn-copy-tweet');
    const btnSendTweet = document.getElementById('btn-send-tweet');
    
    // Circular progress settings
    const circleRadius = 11;
    const circleCircumference = 2 * Math.PI * circleRadius;
    charProgressCircle.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;
    charProgressCircle.style.strokeDashoffset = circleCircumference;

    // --- 1. API CONNECTION & DATA FETCHING ---
    
    async function fetchReleaseNotes(forceRefresh = false) {
        setConnectionStatus('syncing', 'Syncing...');
        showLoadingState();
        
        // Add spin animation to refresh icon
        refreshIcon.classList.add('fa-spin');
        
        try {
            const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            if (data.success) {
                releaseNotesData = data.entries;
                processData();
                renderFeed();
                updateDashboardStats();
                setConnectionStatus('connected', 'Connected');
                showToast('Release notes synced successfully', 'success');
            } else {
                throw new Error(data.error || 'Server returned failure status.');
            }
        } catch (error) {
            console.error('Fetch error:', error);
            setConnectionStatus('error', 'Error');
            showErrorState(error.message);
            showToast('Failed to sync release notes', 'error');
        } finally {
            refreshIcon.classList.remove('fa-spin');
        }
    }

    function setConnectionStatus(status, text) {
        statusContainer.className = 'status-indicator';
        statusContainer.classList.add(status);
        statusText.textContent = text;
    }

    // --- 2. DATA PARSING & PROCESSING ---
    
    function processData() {
        parsedUpdates = [];
        
        releaseNotesData.forEach(entry => {
            const updates = parseEntryContent(entry);
            parsedUpdates.push(...updates);
        });
    }

    function parseEntryContent(entry) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(entry.content, 'text/html');
        const children = Array.from(doc.body.children);
        const updates = [];
        
        if (children.length === 0) {
            const text = doc.body.textContent ? doc.body.textContent.trim() : '';
            if (text) {
                updates.push({
                    id: entry.id + '_raw',
                    date: entry.title,
                    link: entry.link,
                    type: 'other',
                    typeLabel: 'Update',
                    html: doc.body.innerHTML,
                    text: text
                });
            }
            return updates;
        }
        
        let currentHeader = null;
        let currentElements = [];
        
        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            const tag = child.tagName.toLowerCase();
            
            // Check if it's a section header
            if (tag === 'h3' || tag === 'h2' || tag === 'h4') {
                if (currentHeader && currentElements.length > 0) {
                    updates.push(createUpdateObj(entry, currentHeader, currentElements));
                }
                currentHeader = child;
                currentElements = [];
            } else {
                if (!currentHeader) {
                    // Implicit "Update" category for early paragraphs
                    currentHeader = document.createElement('h3');
                    currentHeader.textContent = 'Update';
                }
                currentElements.push(child);
            }
        }
        
        // Push remaining elements
        if (currentHeader && currentElements.length > 0) {
            updates.push(createUpdateObj(entry, currentHeader, currentElements));
        }
        
        // Edge case: empty updates list, fallback to raw HTML representation
        if (updates.length === 0 && doc.body.textContent.trim()) {
            updates.push({
                id: entry.id + '_fallback',
                date: entry.title,
                link: entry.link,
                type: 'other',
                typeLabel: 'Update',
                html: doc.body.innerHTML,
                text: doc.body.textContent.trim()
            });
        }
        
        return updates;
    }

    function createUpdateObj(entry, headerEl, elements) {
        const typeLabel = headerEl.textContent.trim();
        const labelLower = typeLabel.toLowerCase();
        
        let type = 'other';
        if (labelLower.includes('feature') || labelLower.includes('new')) {
            type = 'feature';
        } else if (labelLower.includes('change') || labelLower.includes('update') || labelLower.includes('mod')) {
            type = 'changed';
        } else if (labelLower.includes('deprecat') || labelLower.includes('remov')) {
            type = 'deprecated';
        }
        
        // Create clean cloned node structure for HTML body
        const tempDiv = document.createElement('div');
        elements.forEach(el => tempDiv.appendChild(el.cloneNode(true)));
        
        // Format links in body to open in new tab
        tempDiv.querySelectorAll('a').forEach(a => {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener noreferrer');
        });
        
        return {
            id: `${entry.id}_${Math.random().toString(36).substr(2, 5)}`,
            date: entry.title,
            link: entry.link,
            type: type,
            typeLabel: typeLabel,
            html: tempDiv.innerHTML,
            text: tempDiv.textContent.replace(/\s+/g, ' ').trim()
        };
    }

    // --- 3. RENDERING ENGINE ---
    
    function renderFeed() {
        const filtered = getFilteredData();
        
        if (filtered.length === 0) {
            notesList.style.display = 'none';
            emptyContainer.style.display = 'flex';
            return;
        }
        
        emptyContainer.style.display = 'none';
        notesList.style.display = 'block';
        notesList.innerHTML = '';
        
        // Group filtered updates by Date
        const grouped = {};
        filtered.forEach(update => {
            if (!grouped[update.date]) {
                grouped[update.date] = {
                    date: update.date,
                    link: update.link,
                    items: []
                };
            }
            grouped[update.date].items.push(update);
        });
        
        // Render grouped cards
        Object.values(grouped).forEach(group => {
            const dateGroupDiv = document.createElement('div');
            dateGroupDiv.className = 'note-date-group';
            
            // Sticky date header
            const headerDiv = document.createElement('div');
            headerDiv.className = 'date-header-sticky';
            headerDiv.innerHTML = `
                <div class="date-title">
                    <i class="fa-solid fa-calendar"></i>
                    <h2>${group.date}</h2>
                </div>
                <a href="${group.link}" target="_blank" rel="noopener noreferrer" class="date-link" title="Open official notes">
                    <span>Official Notes</span>
                    <i class="fa-solid fa-arrow-up-right-from-square"></i>
                </a>
            `;
            dateGroupDiv.appendChild(headerDiv);
            
            // Inner updates
            group.items.forEach(update => {
                const card = document.createElement('article');
                card.className = `update-card ${update.type}-card`;
                card.id = `card-${update.id}`;
                
                card.innerHTML = `
                    <div class="update-header">
                        <span class="badge badge-${update.type}">${update.typeLabel}</span>
                        <div class="card-actions">
                            <button class="action-btn copy-content-btn" title="Copy update text">
                                <i class="fa-solid fa-copy"></i>
                            </button>
                            <button class="action-btn tweet-btn" title="Compose tweet for this update">
                                <i class="fa-brands fa-x-twitter"></i>
                            </button>
                        </div>
                    </div>
                    <div class="update-content">
                        ${update.html}
                    </div>
                `;
                
                // Add event listeners directly to action buttons
                card.querySelector('.copy-content-btn').addEventListener('click', () => {
                    copyToClipboard(update.text, 'Update text copied to clipboard!');
                });
                
                card.querySelector('.tweet-btn').addEventListener('click', () => {
                    openTweetComposer(update);
                });
                
                dateGroupDiv.appendChild(card);
            });
            
            notesList.appendChild(dateGroupDiv);
        });
    }

    function getFilteredData() {
        return parsedUpdates.filter(update => {
            // Category filter
            if (activeFilter !== 'all' && update.type !== activeFilter) {
                return false;
            }
            
            // Search query filter
            if (searchQuery) {
                const query = searchQuery.toLowerCase();
                const matchesText = update.text.toLowerCase().includes(query);
                const matchesDate = update.date.toLowerCase().includes(query);
                const matchesBadge = update.typeLabel.toLowerCase().includes(query);
                return matchesText || matchesDate || matchesBadge;
            }
            
            return true;
        });
    }

    function updateDashboardStats() {
        valTotalDays.textContent = releaseNotesData.length;
        valTotalUpdates.textContent = parsedUpdates.length;
        
        if (releaseNotesData.length > 0) {
            valLatestDate.textContent = releaseNotesData[0].title;
        } else {
            valLatestDate.textContent = '-';
        }
    }

    // --- 4. VIEW STATE UTILITIES ---
    
    function showLoadingState() {
        loadingContainer.style.display = 'flex';
        errorContainer.style.display = 'none';
        notesList.style.display = 'none';
        emptyContainer.style.display = 'none';
    }

    function showErrorState(msg) {
        loadingContainer.style.display = 'none';
        errorContainer.style.display = 'flex';
        errorMessage.textContent = msg;
        notesList.style.display = 'none';
        emptyContainer.style.display = 'none';
    }

    // --- 5. TWEET COMPOSER SYSTEM ---
    
    let activeTweetingUpdate = null;
    
    function openTweetComposer(update) {
        activeTweetingUpdate = update;
        
        // Generate pre-populated text block
        const tweetText = generateTweetText(update);
        tweetTextarea.value = tweetText;
        
        // Build card preview metadata
        previewTitle.textContent = `BigQuery Update - ${update.date}`;
        previewUrl.textContent = new URL(update.link).hostname;
        
        updateCharCount();
        
        // Show Modal
        tweetModal.style.display = 'flex';
        tweetTextarea.focus();
        // Place cursor at the end of the text
        tweetTextarea.setSelectionRange(tweetText.length, tweetText.length);
    }
    
    function generateTweetText(update) {
        const prefix = `BigQuery ${update.typeLabel} (${update.date}): `;
        const link = `\nSource: ${update.link}`;
        
        // Limit character space for text body
        // 280 max - (prefix length) - (link length) - (buffer for space and ellipsis)
        const budget = 280 - prefix.length - link.length - 4;
        
        let desc = update.text;
        // Clean double spaces
        desc = desc.replace(/\s+/g, ' ').trim();
        
        if (desc.length > budget) {
            desc = desc.substring(0, budget) + '...';
        }
        
        return `${prefix}${desc}${link}`;
    }

    function updateCharCount() {
        const len = tweetTextarea.value.length;
        charCountEl.textContent = len;
        
        // Character limit progress ring logic
        const percent = Math.min(100, (len / 280) * 100);
        const offset = circleCircumference - (percent / 100) * circleCircumference;
        charProgressCircle.style.strokeDashoffset = offset;
        
        // Change colors at threshold bounds
        const countWrapper = charCountEl.parentElement;
        if (len > 280) {
            charProgressCircle.style.stroke = '#ef4444'; // Red
            countWrapper.className = 'char-count-wrapper danger';
            btnSendTweet.disabled = true;
        } else if (len > 250) {
            charProgressCircle.style.stroke = '#f59e0b'; // Amber
            countWrapper.className = 'char-count-wrapper warning';
            btnSendTweet.disabled = false;
        } else {
            charProgressCircle.style.stroke = '#3b82f6'; // Blue
            countWrapper.className = 'char-count-wrapper';
            btnSendTweet.disabled = false;
        }
    }

    function closeTweetComposer() {
        tweetModal.style.display = 'none';
        activeTweetingUpdate = null;
    }

    // --- 6. EVENT INTERACTION LISTENERS ---
    
    // Refresh trigger
    btnRefresh.addEventListener('click', () => fetchReleaseNotes(true));
    btnRetry.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Export CSV trigger
    btnExportCsv.addEventListener('click', exportToCSV);
    
    // Search Box Logic
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim();
        if (searchQuery.length > 0) {
            searchClearBtn.style.display = 'flex';
        } else {
            searchClearBtn.style.display = 'none';
        }
        renderFeed();
    });
    
    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        searchInput.focus();
        renderFeed();
    });

    // Category button filters
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeFilter = btn.dataset.type;
            renderFeed();
        });
    });

    // Modal Events
    btnCloseModal.addEventListener('click', closeTweetComposer);
    
    // Click outside modal content to close
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) {
            closeTweetComposer();
        }
    });

    tweetTextarea.addEventListener('input', updateCharCount);
    
    // Copy composed tweet text
    btnCopyTweet.addEventListener('click', () => {
        copyToClipboard(tweetTextarea.value, 'Tweet text copied to clipboard!');
    });

    // Redirect to X Web Intent
    btnSendTweet.addEventListener('click', () => {
        const text = tweetTextarea.value;
        if (text.length > 280) {
            showToast('Tweet content exceeds the 280 character limit', 'error');
            return;
        }
        const encoded = encodeURIComponent(text);
        const twitterUrl = `https://x.com/intent/tweet?text=${encoded}`;
        
        // Open share intent in new tab
        window.open(twitterUrl, '_blank', 'width=550,height=420');
        closeTweetComposer();
        showToast('Redirected to X Tweet composer!', 'success');
    });

    // --- 7. HELPER ACTIONS ---
    
    function exportToCSV() {
        const filtered = getFilteredData();
        if (filtered.length === 0) {
            showToast('No updates to export', 'error');
            return;
        }
        
        const headers = ['Date', 'Category', 'Update Content', 'Reference Link'];
        const rows = filtered.map(update => {
            const cleanText = update.text.replace(/"/g, '""');
            return [
                `"${update.date}"`,
                `"${update.typeLabel}"`,
                `"${cleanText}"`,
                `"${update.link}"`
            ];
        });
        
        const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        
        const dateStr = new Date().toISOString().split('T')[0];
        link.setAttribute('href', url);
        link.setAttribute('download', `bigquery_release_notes_${dateStr}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        showToast(`Successfully exported ${filtered.length} updates to CSV!`, 'success');
    }

    function copyToClipboard(text, successMsg) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
                .then(() => showToast(successMsg, 'success'))
                .catch(err => {
                    console.error('Clipboard write failure:', err);
                    fallbackCopyText(text, successMsg);
                });
        } else {
            fallbackCopyText(text, successMsg);
        }
    }
    
    function fallbackCopyText(text, successMsg) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        try {
            document.execCommand('copy');
            showToast(successMsg, 'success');
        } catch (err) {
            console.error('Fallback copy command failed:', err);
            showToast('Unable to copy text. Please select and copy manually.', 'error');
        }
        document.body.removeChild(textarea);
    }

    function showToast(msg, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let iconClass = 'fa-circle-check';
        if (type === 'error') iconClass = 'fa-circle-xmark';
        else if (type === 'info') iconClass = 'fa-circle-info';
        
        toast.innerHTML = `
            <i class="fa-solid ${iconClass}"></i>
            <span>${msg}</span>
        `;
        
        container.appendChild(toast);
        
        // Toast lifespans
        setTimeout(() => {
            toast.style.animation = 'toastSlideIn 0.3s reverse forwards';
            setTimeout(() => {
                container.removeChild(toast);
            }, 300);
        }, 3500);
    }

    // --- 8. BOOTSTRAP INIT ---
    fetchReleaseNotes();
});
