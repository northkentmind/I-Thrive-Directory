function initDirectory() {
let allServices = [];
let lastFiltered = [];
let currentPage = 1;
let pageSize = 25;

const searchInput = document.getElementById('searchInput');
const thriveFilter = document.getElementById('filterThrive');
const ageFilter = document.getElementById('filterAge');
const areaFilter = document.getElementById('filterArea');
const audienceFilter = document.getElementById('filterAudience');
const categoryFilter = document.getElementById('filterCategory');
const referrerFilter = document.getElementById('filterReferrer');
const resetBtn = document.getElementById('resetFilters');
const pageSizeSelect = document.getElementById('pageSize');
const paginationContainer = document.getElementById('pagination');

Promise.all([fetch('Data/directory.csv'), fetch('Data/support_category.csv')])
  .then(responses => Promise.all(responses.map(r => r.text())))
  .then(([dirText, catText]) => {
    allServices = parseCSV(dirText);
    const catRows = parseCSV(catText); // expects header 'Name' -> normalized to 'name'
    const categories = catRows.map(r => (r.name || '').toString().trim()).filter(Boolean);
    const referrers = allServices.map(s => (s['who can refer'] || '').toString().trim()).filter(Boolean);
    populateCategoryFilter(categories);
    populateReferrerFilter(referrers);
    applyFilters();
  })
  .catch(err => console.error(err));

function parseCSV(text) {
	// Robust CSV parser that handles quoted fields and embedded newlines
	const rows = [];
	let cur = '';
	let row = [];
	let inQuotes = false;

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];

		if (ch === '"') {
			// handle escaped double quote ""
			if (inQuotes && text[i + 1] === '"') {
				cur += '"';
				i++;
			} else {
				inQuotes = !inQuotes;
			}
		} else if (ch === ',' && !inQuotes) {
			row.push(cur);
			cur = '';
		} else if ((ch === '\n' || ch === '\r') && !inQuotes) {
			// end of record
			// handle CRLF
			if (ch === '\r' && text[i + 1] === '\n') i++;
			row.push(cur);
			rows.push(row);
			row = [];
			cur = '';
		} else {
			cur += ch;
		}
	}
	// push last value if any
	if (cur !== '' || row.length) {
		row.push(cur);
		rows.push(row);
	}

	if (rows.length === 0) return [];

	// normalize headers to expected keys
	const rawHeaders = rows[0].map(h => (h || '').toString().trim());
	function normalizeHeader(h) {
		const hh = h.toLowerCase().trim();
        if (hh.includes('concat')) return 'name';
		if (hh.includes('thrive')) return 'i-thrive';
		if (hh.includes('weblink')) return 'weblinks';
		if (hh.includes('support category')) return 'support category';
		if (hh === 'age range' || hh === 'age') return 'age range';
		if (hh.includes('school service')) return 'school service';
		if (hh.includes('how to refer')) return 'how to refer';
		if (hh.includes('who can refer')) return 'who can refer';
		// common simple mappings
		if (hh === 'service') return 'service';
		if (hh === 'provider') return 'provider';
		if (hh === 'description') return 'description';
		// fallback: collapse whitespace
		return hh.replace(/\s+/g, ' ');
	}
	const headers = rawHeaders.map(normalizeHeader);

	return rows.slice(1).map(cells => {
		const obj = {};
		for (let i = 0; i < headers.length; i++) {
			const key = headers[i] || `col${i}`;
			let val = (cells[i] ?? '').toString().trim();
			if (val === '') val = '';
			obj[key] = val;
		}
		return obj;
	});
}

function normalizeSupportNeed(value) {
	const raw = (value || '').toString().trim();
	const lower = raw.toLowerCase();
	if (!lower) return '';
	if (lower.includes('getting more help') || lower.includes('specialist')) return 'Getting More Help';
	if (lower.includes('getting help') || lower.includes('goals based')) return 'Getting Help';
	if (lower.includes('advice & signposting') || lower.includes('advice and signposting')) return 'Advice & Signposting';
	if (lower.includes('risk support')) return 'Risk Support';
	if (lower.includes('thriving')) return 'Thriving';
	return raw;
}

function sanitizeText(text) {
	// Clean problematic characters and prepare for safe HTML display
	let cleaned = (text || '').toString()
		// Replace common encoding errors with correct characters
		.replace(/[\u0092\u0091]/g, "'")  // Smart quotes to apostrophe
		.replace(/[\u0093\u0094]/g, '"')  // Smart double quotes to regular quotes
		.replace(/[\u0096\u0097]/g, '-')  // Smart dashes to hyphen
		.replace(/[\u2013\u2014]/g, '-')  // En/em dashes to hyphen
		.replace(/[\u2026]/g, '...')      // Ellipsis to three dots
		.replace(/[\uFFFD]/g, '')         // Remove replacement character
		.trim();
	
	// Escape HTML special characters for safe display
	const div = document.createElement('div');
	div.textContent = cleaned;
	return div.innerHTML;
}

function populateCategoryFilter(categories) {
	// remove old options except the first "All"
	while (categoryFilter.options.length > 1) {
		categoryFilter.remove(1);
	}

	const uniq = [...new Set(categories.map(c => c.toString().trim()))].filter(Boolean);
	uniq.sort((a, b) => a.localeCompare(b));

	uniq.forEach(cat => {
		const opt = document.createElement('option');
		opt.textContent = cat;
		opt.value = cat;
		categoryFilter.appendChild(opt);
	});
}

function populateReferrerFilter(referrers) {
	// remove old options except the first "All"
	while (referrerFilter.options.length > 1) {
		referrerFilter.remove(1);
	}

	const uniq = [...new Set(referrers.map(r => r.toString().trim()))].filter(Boolean);
	uniq.sort((a, b) => a.localeCompare(b));

	uniq.forEach(ref => {
		const opt = document.createElement('option');
		opt.textContent = ref;
		opt.value = ref;
		referrerFilter.appendChild(opt);
	});
}

function applyFilters() {
	const search = searchInput.value.toLowerCase();
	const thrive = thriveFilter.value;
	const age = ageFilter.value; // normalized token from option value
	const area = areaFilter.value;
	const audience = audienceFilter.value;
	const category = categoryFilter.value;
	const referrer = referrerFilter.value;

	const filtered = allServices.filter(service => {
		const svcName = (service.name || service.service || '').toString().toLowerCase();
		const prov = (service.provider || '').toString().toLowerCase();
		const desc = (service.description || '').toString().toLowerCase();
		const svcCategory = (service['support category'] || '').toString().toLowerCase();

		const matchesSearch =
			!search ||
			svcName.includes(search) ||
			prov.includes(search) ||
			desc.includes(search) ||
			svcCategory.includes(search);

		const svcThrive = normalizeSupportNeed(service['i-thrive']);
		const svcAgeRaw = (service['age range'] || '').toString();
		const svcCategoryRaw = (service['support category'] || '').toString();
		const svcAreaRaw = (service['area'] || '').toString();
		const svcAudience = (service['audience'] || '').toString().toLowerCase();
		const svcReferrer = (service['who can refer'] || '').toString();

		// age matching: now that all ages are standardized, we can do simple matching
		let matchAge = true;
		if (age) {
			const svcAgeLower = svcAgeRaw.toLowerCase();
			const selLower = age.toLowerCase();

			// "All ages" services always match, regardless of selected age
			if (svcAgeLower === 'all ages') {
				matchAge = true;
			} else if (selLower === 'all ages') {
				// when user explicitly selects "All ages", only show services also marked "All ages"
				matchAge = false;
			} else {
				// exact match on standardized age values
				matchAge = svcAgeLower === selLower;
			}
		}

		// area matching: empty area = Medway (local), otherwise match selected area
		let matchArea = true;
		if (area) {
			const sel = area.toLowerCase().trim();
			const svcArea = svcAreaRaw.toLowerCase().trim();
			if (sel === 'medway') {
				// Medway services have empty area field
				matchArea = !svcArea;
			} else if (sel === 'national') {
				// National services have 'National' in area field
				matchArea = svcArea === 'national';
			}
		}

		// audience matching
		let matchAudience = true;
		if (audience) {
			const sel = audience.toLowerCase().trim();
			matchAudience = svcAudience === sel;
		}

		const matchThrive = !thrive || svcThrive.toLowerCase() === thrive.toLowerCase();
		// category matching: service cells may contain multiple categories (e.g. "Wellbeing; Family Support")
		let matchCategory = true;
		if (category) {
			const sel = category.toLowerCase().trim();
			const svcCatRaw = (svcCategoryRaw || '').toString();
			// split on semicolon (or slash/and when separating multiple categories)
			// but do NOT split on & when it's part of a category name like "Physical & sexual health"
			const svcTokens = svcCatRaw
				.toLowerCase()
				.split(/;/)
				.map(t => t.trim())
				.filter(Boolean);
			// Match only whole category names, not partial matches
			matchCategory = svcTokens.includes(sel);
		}
		const matchReferrer = !referrer || svcReferrer.toLowerCase() === referrer.toLowerCase();

		return matchesSearch && matchThrive && matchAge && matchArea && matchAudience && matchCategory && matchReferrer;
	});

	// Sort: Medway services first, then National
	filtered.sort((a, b) => {
		const aArea = (a['area'] || '').toString().toLowerCase();
		const bArea = (b['area'] || '').toString().toLowerCase();
		
		// Medway (empty) comes before National
		if (!aArea && bArea) return -1;
		if (aArea && !bArea) return 1;
		return 0;
	});

	// store filtered list and reset paging
	lastFiltered = filtered;
	currentPage = 1;
	pageSize = parseInt(pageSizeSelect?.value || pageSize, 10) || pageSize;
	renderPagedResults();
}

function renderPagedResults() {
	const total = lastFiltered.length;
	if (!paginationContainer) {
		// fallback: directly render all if pagination UI not present
		renderServices(lastFiltered);
		return;
	}

	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	// clamp currentPage
	if (currentPage > totalPages) currentPage = totalPages;
	if (currentPage < 1) currentPage = 1;

	const start = (currentPage - 1) * pageSize;
	const end = Math.min(total, start + pageSize);
	const pageItems = lastFiltered.slice(start, end);

	// update count text
	const countEl = document.getElementById('resultsCount');
	if (total === 0) {
		countEl.textContent = 'Showing 0 services';
	} else {
		countEl.textContent = `Showing ${start + 1}-${end} of ${total} services`;
	}

	// render current page items
	renderServices(pageItems);
	// render pagination controls
	renderPagination(totalPages);
}

function renderPagination(totalPages) {
	paginationContainer.innerHTML = '';

	if (totalPages <= 1) return;

	const createBtn = (text, cls = '') => {
		const b = document.createElement('button');
		b.type = 'button';
		b.className = cls;
		b.textContent = text;
		return b;
	};

	// Prev
	const prev = createBtn('Prev', 'page-btn prev');
	prev.disabled = currentPage === 1;
	prev.addEventListener('click', () => {
		if (currentPage > 1) {
			currentPage--;
			renderPagedResults();
		}
	});
	paginationContainer.appendChild(prev);

	// If total pages small, show all
	if (totalPages <= 7) {
		for (let p = 1; p <= totalPages; p++) {
			const cls = p === currentPage ? 'page-btn page-active' : 'page-btn';
			const btn = createBtn(p, cls);
			btn.addEventListener('click', () => {
				if (currentPage === p) return;
				currentPage = p;
				renderPagedResults();
			});
			paginationContainer.appendChild(btn);
		}
	} else {
		// Always show first page
		const firstBtn = createBtn(1, currentPage === 1 ? 'page-btn page-active' : 'page-btn');
		firstBtn.addEventListener('click', () => {
			if (currentPage === 1) return;
			currentPage = 1;
			renderPagedResults();
		});
		paginationContainer.appendChild(firstBtn);

		const maxSide = 2; // pages to show on each side of current
		let left = Math.max(2, currentPage - maxSide);
		let right = Math.min(totalPages - 1, currentPage + maxSide);

		// Adjust window when near edges
		if (currentPage - 1 <= maxSide) {
			right = 1 + maxSide * 2;
			right = Math.min(totalPages - 1, right);
			left = 2;
		}
		if (totalPages - currentPage <= maxSide) {
			left = Math.max(2, totalPages - (maxSide * 2));
			right = totalPages - 1;
		}

		// left ellipsis
		if (left > 2) {
			const ell = document.createElement('span');
			ell.className = 'page-ellipsis';
			ell.textContent = '…';
			paginationContainer.appendChild(ell);
		}

		// window pages
		for (let p = left; p <= right; p++) {
			const cls = p === currentPage ? 'page-btn page-active' : 'page-btn';
			const btn = createBtn(p, cls);
			btn.addEventListener('click', () => {
				if (currentPage === p) return;
				currentPage = p;
				renderPagedResults();
			});
			paginationContainer.appendChild(btn);
		}

		// right ellipsis
		if (right < totalPages - 1) {
			const ell = document.createElement('span');
			ell.className = 'page-ellipsis';
			ell.textContent = '…';
			paginationContainer.appendChild(ell);
		}

		// Always show last page
		const lastBtn = createBtn(totalPages, currentPage === totalPages ? 'page-btn page-active' : 'page-btn');
		lastBtn.addEventListener('click', () => {
			if (currentPage === totalPages) return;
			currentPage = totalPages;
			renderPagedResults();
		});
		paginationContainer.appendChild(lastBtn);
	}

	// Next
	const next = createBtn('Next', 'page-btn next');
	next.disabled = currentPage === totalPages;
	next.addEventListener('click', () => {
		if (currentPage < totalPages) {
			currentPage++;
			renderPagedResults();
		}
	});
	paginationContainer.appendChild(next);
}

// page size change handler
if (pageSizeSelect) {
	pageSizeSelect.addEventListener('change', () => {
		pageSize = parseInt(pageSizeSelect.value, 10) || pageSize;
		currentPage = 1;
		renderPagedResults();
	});
}

function renderServices(services) {
  const list = document.getElementById('serviceList');

  list.innerHTML = '';

  services.forEach(service => {
    const li = document.createElement('li');
    const rawSupportNeed = (service['i-thrive'] || '').toString().trim();
    const supportNeed = normalizeSupportNeed(rawSupportNeed);
    const supportClass = supportNeed.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    li.className = `service-card${supportClass ? ` support-need-${supportClass}` : ''}`;

    const description = sanitizeText(service.description || '');
    const showToggle = description.length > 180;
    const referralProcess = sanitizeText(service['how to refer'] || '');
    const referrer = sanitizeText(service['who can refer'] || '');
    const name = sanitizeText(service.name || '');
    const ageRange = sanitizeText(service['age range'] || '');

    li.innerHTML = `
      <h3>${name}</h3>
      ${supportNeed ? `<span class="support-need-pill support-need-${supportClass}">${supportNeed} · ${ageRange}</span>` : ''}

      <p class="description">
        ${description}
      </p>

      ${referralProcess ? `<p class="referral-info"><strong>How to refer:</strong> ${referralProcess}</p>` : ''}
      ${referrer ? `<p class="referral-info"><strong>Who can refer:</strong> ${referrer}</p>` : ''}

      <div class="card-actions">
        ${showToggle ? `<button type="button" class="toggle-description" aria-expanded="false">Read More</button>` : ''}
        ${
          service.weblinks
            ? `<a href="${sanitizeText(service.weblinks)}" class="service-link" target="_blank">
                Visit Website
              </a>`
            : ''
        }
      </div>
    `;

    const toggleButton = li.querySelector('.toggle-description');
    if (toggleButton) {
      const descEl = li.querySelector('.description');
      toggleButton.addEventListener('click', () => {
        const expanded = descEl.classList.toggle('expanded');
        toggleButton.textContent = expanded ? 'Show Less' : 'Read More';
        toggleButton.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      });
    }

    list.appendChild(li);
  });
}

const thriveInfoData = {
  whatIs: {
    title: 'What is i-THRIVE?',
    text: 'i-THRIVE groups mental health support into different areas, based on needs. This makes it easier to see what support is available and find what feels right, helping people feel better and thrive.'
  },
  gettingAdvice: {
    title: 'Getting advice',
    text: 'This is for when information or guidance is enough. It may include tips, resources, or being signposted to other support.'
  },
  gettingHelp: {
    title: 'Getting help',
    text: 'This is for when some support is needed. It is usually short-term and focused on goals for one need.'
  },
  gettingMoreHelp: {
    title: 'Getting more help',
    text: 'This is for when longer or more specialist help is best. Usually there are multiple needs that require support.'
  },
  gettingRiskSupport: {
    title: 'Getting risk support',
    text: 'This is for when someone is in crisis or at risk. Support focuses on keeping people safe and responding to urgent needs.'
  }
};

function setThriveInfo(key) {
  const infoCopy = document.getElementById('thriveInfoCopy');
  if (!infoCopy) return;
  const info = thriveInfoData[key];
  if (!info) {
    infoCopy.innerHTML = '<p>Select a level above to see what it means.</p>';
    return;
  }
  infoCopy.innerHTML = `
    <h3>${info.title}</h3>
    <p>${info.text}</p>
  `;
}

function initThriveInfoButtons() {
  const buttons = document.querySelectorAll('.thrive-info-btn');
  if (!buttons.length) return;
  buttons.forEach(button => {
    button.addEventListener('click', () => {
      buttons.forEach(btn => btn.classList.remove('active'));
      button.classList.add('active');
      setThriveInfo(button.dataset.info);
    });
  });
}

initThriveInfoButtons();

/* Event listeners */
searchInput.addEventListener('input', applyFilters);
thriveFilter.addEventListener('change', applyFilters);
ageFilter.addEventListener('change', applyFilters);
categoryFilter.addEventListener('change', applyFilters);
referrerFilter.addEventListener('change', applyFilters);
areaFilter.addEventListener('change', applyFilters);
audienceFilter.addEventListener('change', applyFilters);

resetBtn.addEventListener('click', () => {
  searchInput.value = '';
  thriveFilter.value = '';
  ageFilter.value = '';
  categoryFilter.value = '';
  referrerFilter.value = '';
  areaFilter.value = '';
  audienceFilter.value = '';
  applyFilters();
});

}
