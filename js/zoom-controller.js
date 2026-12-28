// ================= 🔍 FEATURE 1: PINCH-TO-ZOOM & ZOOM CONTROLS FOR SCHEDULE VIEW =================

class ScheduleZoomController {
    constructor(containerId = 'scheduleTableWrapper', tableId = 'pdfExportArea') {
        this.container = document.getElementById(containerId);
        this.table = document.getElementById(tableId);
        this.currentZoom = 1.0;
        this.minZoom = 0.5;
        this.maxZoom = 2.5;
        this.zoomStep = 0.1;
        
        // Touch pinch tracking
        this.touchDistance = 0;
        this.lastTouchDistance = 0;
        
        this.init();
    }
    
    init() {
        if (!this.container || !this.table) {
            console.warn("⚠️ Zoom controller: container or table not found");
            return;
        }
        
        // Create zoom controls UI
        this.createZoomControls();
        
        // Add event listeners
        this.attachEventListeners();
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => this.refreshLayout());
            this.resizeObserver.observe(this.table);
        }
        
        console.log("✅ Schedule Zoom Controller initialized");
    }
    
    createZoomControls() {
        // Check if controls already exist
        if (document.getElementById('zoomControlsBar')) {
            return;
        }
        
        // Create zoom controls INSIDE the schedule container, not in body
        const controlsHtml = `
            <div id="zoomControlsBar" class="absolute top-4 right-6 z-40 bg-white rounded-2xl shadow-lg border border-slate-200 p-3 flex items-center gap-2 font-lao">
                <!-- Zoom Out Button -->
                <button id="zoomOutBtn" type="button" title="ຊາກໃຫ້ນ້ອຍ (Ctrl+Minus)" class="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition cursor-pointer active:scale-95">
                    <span class="material-symbols-outlined text-xl">zoom_out</span>
                </button>
                
                <!-- Zoom Level Display -->
                <div class="px-3 py-2 bg-slate-50 rounded-lg min-w-fit text-sm font-semibold text-slate-700">
                    <span id="zoomPercentDisplay">100%</span>
                </div>
                
                <!-- Zoom In Button -->
                <button id="zoomInBtn" type="button" title="ຂະຫຍາຍ (Ctrl+Plus)" class="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition cursor-pointer active:scale-95">
                    <span class="material-symbols-outlined text-xl">zoom_in</span>
                </button>
                
                <!-- Reset Button -->
                <button id="zoomResetBtn" type="button" title="ຣີເຊັດ (Ctrl+0)" class="p-2 hover:bg-brand-red hover:text-white rounded-lg text-slate-600 transition cursor-pointer active:scale-95">
                    <span class="material-symbols-outlined text-xl">restore</span>
                </button>
            </div>
        `;
        
        // Insert controls INSIDE the schedule container wrapper (position relative)
        if (!this.container.style.position || this.container.style.position === 'static') {
            this.container.style.position = 'relative';
        }
        this.container.insertAdjacentHTML('afterbegin', controlsHtml);
        
        // Add event listeners to buttons
        const zoomOutBtn = document.getElementById('zoomOutBtn');
        const zoomInBtn = document.getElementById('zoomInBtn');
        const zoomResetBtn = document.getElementById('zoomResetBtn');
        
        if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => this.zoomOut());
        if (zoomInBtn) zoomInBtn.addEventListener('click', () => this.zoomIn());
        if (zoomResetBtn) zoomResetBtn.addEventListener('click', () => this.resetZoom());
    }
    
    attachEventListeners() {
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.ctrlKey || e.metaKey) {
                if (e.key === '-' || e.key === '_') {
                    e.preventDefault();
                    this.zoomOut();
                }
                if (e.key === '+' || e.key === '=') {
                    e.preventDefault();
                    this.zoomIn();
                }
                if (e.key === '0') {
                    e.preventDefault();
                    this.resetZoom();
                }
            }
        });
        
        // Mouse wheel zoom (Ctrl+scroll)
        this.container.addEventListener('wheel', (e) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                if (e.deltaY < 0) {
                    this.zoomIn();
                } else {
                    this.zoomOut();
                }
            }
        }, { passive: false });
        
        // Touch pinch zoom
        this.container.addEventListener('touchstart', (e) => this.onTouchStart(e), { passive: false });
        this.container.addEventListener('touchmove', (e) => this.onTouchMove(e), { passive: false });
        this.container.addEventListener('touchend', (e) => this.onTouchEnd(e), { passive: false });
    }
    
    // Keyboard & Mouse wheel zoom methods
    zoomIn() {
        this.setZoom(this.currentZoom + this.zoomStep);
    }
    
    zoomOut() {
        this.setZoom(this.currentZoom - this.zoomStep);
    }
    
    resetZoom() {
        this.setZoom(1.0);
    }
    
    setZoom(zoomLevel) {
        // Clamp zoom between min and max
        zoomLevel = Math.max(this.minZoom, Math.min(this.maxZoom, zoomLevel));
        
        // Round to 1 decimal place
        zoomLevel = Math.round(zoomLevel * 10) / 10;
        
        this.currentZoom = zoomLevel;
        
        this.refreshLayout();
        
        // Update display
        const percentage = Math.round(zoomLevel * 100);
        const display = document.getElementById('zoomPercentDisplay');
        if (display) {
            display.innerText = percentage + '%';
        }
        
    }

    refreshLayout() {
        if (!this.table || this.suspendLayout) return;
        if (typeof CSS !== 'undefined' && CSS.supports('zoom', '1')) {
            this.table.style.transform = '';
            this.table.style.marginRight = '';
            this.table.style.marginBottom = '';
            this.table.style.zoom = this.currentZoom;
        } else {
            this.table.style.zoom = '';
            this.table.style.transform = `scale(${this.currentZoom})`;
            this.table.style.transformOrigin = 'top left';
            this.table.style.marginLeft = '0';
            this.table.style.marginRight = `${Math.max(0, this.table.offsetWidth * (this.currentZoom - 1))}px`;
            this.table.style.marginBottom = `${this.table.offsetHeight * (this.currentZoom - 1)}px`;
        }
    }
    
    // Reset zoom when container becomes visible (e.g., tab switched)
    resetZoomOnViewOpen() {
        // Check if container is visible
        if (this.container && this.container.offsetParent !== null) {
            this.resetZoom();
        }
    }
    
    // Touch pinch zoom methods
    getTouchDistance(touches) {
        if (touches.length < 2) return 0;
        
        const dx = touches[0].clientX - touches[1].clientX;
        const dy = touches[0].clientY - touches[1].clientY;
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    onTouchStart(e) {
        if (e.touches.length === 2) {
            this.touchDistance = this.getTouchDistance(e.touches);
        }
    }
    
    onTouchMove(e) {
        if (e.touches.length === 2) {
            e.preventDefault(); // Prevent default pinch behavior
            
            const newDistance = this.getTouchDistance(e.touches);
            
            if (this.touchDistance > 0) {
                // Calculate zoom delta
                const delta = (newDistance - this.touchDistance) * 0.01;
                this.setZoom(this.currentZoom + delta);
            }
            
            this.touchDistance = newDistance;
        }
    }
    
    onTouchEnd(e) {
        this.touchDistance = 0;
    }
}

// Initialize zoom controller when page is ready
function initScheduleZoom() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            window.scheduleZoom = new ScheduleZoomController('scheduleTableWrapper', 'pdfExportArea');
        });
    } else {
        window.scheduleZoom = new ScheduleZoomController('scheduleTableWrapper', 'pdfExportArea');
    }
}

// Wait for Firestore and schedule elements to be ready
setTimeout(() => {
    if (document.getElementById('scheduleTableWrapper')) {
        initScheduleZoom();
    }
}, 500);

console.log("✅ Schedule Zoom Controller Module Loaded");
