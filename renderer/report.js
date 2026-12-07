var infoMapRenderer = null
var infoUI = null

function updateShindoIcon(value){
    const shindoValue = document.getElementById("shindo");
    const shindoIcon = document.getElementById("shindo_icon");
    const level = String(value ?? "").trim().replace(/\s/g, "").replace("＋", "+");

    if (!shindoValue || !shindoIcon || !/^(0|1|2|3|4|5-|5\+|6-|6\+|7)$/.test(level)) {
        if (shindoIcon) shindoIcon.hidden = true;
        if (shindoValue) shindoValue.classList.add("report-shindo-value-visible");
        return;
    }

    shindoValue.classList.remove("report-shindo-value-visible");
    shindoIcon.alt = `最大震度 ${level}`;
    shindoIcon.onload = () => {
        shindoIcon.hidden = false;
        shindoValue.classList.remove("report-shindo-value-visible");
    };
    shindoIcon.onerror = () => {
        shindoIcon.hidden = true;
        shindoValue.classList.add("report-shindo-value-visible");
    };
    shindoIcon.hidden = true;
    shindoIcon.src = `./shindo_icon/selected/${encodeURIComponent(level)}.png`;
}

class InfoMapRenderer{
    constructor(map, L){
        this.map = map;
        this.L = L;
        this.distributedLayer = this.L.layerGroup().addTo(this.map);
        this.shindo_icons = {
            "1":L.icon({iconUrl:"./shindo_icon/1.png",iconSize:[20,20]}),
            "2":L.icon({iconUrl:"./shindo_icon/2.png",iconSize:[20,20]}),
            "3":L.icon({iconUrl:"./shindo_icon/3.png",iconSize:[20,20]}),
            "4":L.icon({iconUrl:"./shindo_icon/4.png",iconSize:[20,20]}),
            "5-":L.icon({iconUrl:"./shindo_icon/5-.png",iconSize:[20,20]}),
            "5+":L.icon({iconUrl:"./shindo_icon/5+.png",iconSize:[20,20]}),
            "6-":L.icon({iconUrl:"./shindo_icon/6-.png",iconSize:[20,20]}),
            "6+":L.icon({iconUrl:"./shindo_icon/6+.png",iconSize:[20,20]}),
            "7":L.icon({iconUrl:"./shindo_icon/7.png",iconSize:[20,20]})
        }
    }
    renderDistribution(distribution){
        // 清空舊資料
        this.distributedLayer.clearLayers();

        const info = distribution.info;
        const distributed = distribution.distributed;

        // 震央
        const epicenterLat = info.lat;
        const epicenterLon = info.lon;
        const epicenterName = info.epicenter;

        const epicenterIcon = this.L.icon({
            iconUrl: "./shindo_icon/epicenter_tw.png",
            iconSize: [30, 30]
        });

        this.L.marker([epicenterLat, epicenterLon], {
            icon: epicenterIcon,
            title: epicenterName,
            opacity: 1.0
        }).addTo(this.distributedLayer);

        // 震度分布
        for (const s of distributed) {
            const {
                name,
                lat,
                lon,
                shindo,
                pga_sum: pga,
                pgv_sum: pgv
            } = s;

            const shindoIcon = this.shindo_icons[shindo];
            const paneName = `shindo_icon_${shindo}`;

            // 確保 pane 存在（避免重疊層級錯亂）
            if (!this.map.getPane(paneName)) {
                this.map.createPane(paneName);
            }

            const tooltip =
                `<div>${name}</div>` +
                `<div>震度:${shindo}</div>` +
                `<div>PGA:${pga}</div>` +
                `<div>PGV:${pgv}</div>`;

            this.L.marker([lat, lon], {
                icon: shindoIcon,
                title: name,
                opacity: 1.0,
                pane: paneName
            })
            .bindTooltip(tooltip)
            .addTo(this.distributedLayer);
        }

        // 地圖移動
        this.map.panTo([epicenterLat, epicenterLon]);
        this.map.invalidateSize(true);
    }
}

export function mapRendererInitialize(map, L){
    infoMapRenderer = new InfoMapRenderer(map, L);
    infoUI = new InfoUI();
}

class InfoUI{
    constructor(){

    }
    update(distribution){
        let info = distribution;
        let cwbno = info["info"]["cwbNo"];
        let epicenter = info["info"]["epicenter"];
        let epicenter_lat = info["info"]["lat"];//float
        let epicenter_lon = info["info"]["lon"];//float
        let datetime = info["info"]["datetime"];
        let magnitude = info["info"]["magnitude"];
        let max_shindo = info["info"]["max_shindo"];
        let depth = info["info"]["depth"];
        //右側地震報告
        document.getElementById("epitime").innerHTML = datetime;
        document.getElementById("epicenter").innerHTML = epicenter;
        document.getElementById("lat").innerHTML = epicenter_lat;
        document.getElementById("lon").innerHTML = epicenter_lon;
        document.getElementById("magnitude").innerHTML = magnitude;
        document.getElementById("depth").innerHTML = depth;
        document.getElementById("shindo").textContent = max_shindo;
        updateShindoIcon(max_shindo);
        document.getElementById("report_details").style.display = "block";
    }
}

let lastReports = null;
let selectedReportId = null;
let requestNumber = 0;
let lastListContent = '';

function reportRow(info, openReport) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'report-list-row';
    row.dataset.reportId = String(info.id);
    row.setAttribute('aria-pressed', String(row.dataset.reportId === selectedReportId));

    const fields = [
        ['badge', info.max_shindo],
        ['place', info.epicenter],
        ['mag', String(info.magnitude ?? '—').replace(/^ML\s*/i, 'M ')],
        ['time', info.datetime],
        ['depth', `深 ${info.depth ?? '—'}`]
    ];

    for (const [name, value] of fields) {
        const field = document.createElement('span');
        field.className = 'report-list-' + name;
        field.textContent = value ?? '—';

        if (name === 'badge') {
            const level = String(value ?? '').trim().replace('＋', '+').replace('－', '-');
            field.setAttribute('aria-label', `最大震度 ${level || '未知'}`);

            if (/^(?:[0-7]|[56][+-])$/.test(level)) {
                const fallback = field.firstChild;
                const icon = document.createElement('img');
                icon.alt = '';
                icon.hidden = true;

                icon.addEventListener('load', () => {
                    fallback?.remove();
                    icon.hidden = false;
                }, { once: true });

                icon.addEventListener('error', () => icon.remove(), { once: true });

                field.append(icon);
                icon.src = `./shindo_icon/selected/${encodeURIComponent(level)}.png`;
            }
        }

        row.append(field);
    }

    row.addEventListener('click', () => openReport(info.id));
    return row;
}

export function InfoUpdate_full_ws(earthquakeInfo, getDistributionFn, {onInitial, onUpdate} = {}) {
    const list = document.getElementById('earthquakeInfo');
    const status = document.getElementById('report-list-status');
    const latest = earthquakeInfo[0];

    if (lastReports === null) {
        onInitial?.(earthquakeInfo);
    } else if (latest && lastReports[0]?.id !== latest.id) {
        onUpdate?.(latest);
    }
    lastReports = earthquakeInfo;

    const content = JSON.stringify(earthquakeInfo.map(info => [
        info.id, info.max_shindo, info.epicenter, info.magnitude, info.datetime, info.depth
    ]));
    if (content === lastListContent) return;
    lastListContent = content;

    const focusedId = list.contains(document.activeElement) ? document.activeElement.dataset.reportId : null;
    if (!earthquakeInfo.some(info => String(info.id) === selectedReportId)) {
        selectedReportId = null;
        requestNumber++;
        status.textContent = '';
    }

    async function openReport(id) {
        const request = ++requestNumber;
        selectedReportId = String(id);

        for (const row of list.children) {
            row.setAttribute('aria-pressed', String(row.dataset.reportId === selectedReportId));
        }

        status.textContent = '';
        try {
            const distribution = await getDistributionFn(id);
            if (request !== requestNumber) return;
            if (!distribution) throw new Error('缺少震度分布');

            infoMapRenderer.renderDistribution(distribution);
            infoUI.update(distribution);
            status.textContent = '';
        } catch (error) {
            if (request !== requestNumber) return;
            status.textContent = '震度分布載入失敗，請再點一次。';
            console.error('[report]', error);
        }
    }

    list.replaceChildren(...earthquakeInfo.map(info => reportRow(info, openReport)));
    if (!latest) status.textContent = '目前沒有地震報告';

    if (focusedId) {
        [...list.children].find(row => row.dataset.reportId === focusedId)?.focus({ preventScroll: true });
    }
}