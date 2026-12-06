import { InfoUpdate_full_ws, mapRendererInitialize } from './renderer/report.js';
import { EEWTWManager } from './renderer/EEWTW.js';
import { EEWJPManager } from './renderer/EEWJP.js';
import { RFPLUSManager, Flasher as RFPLUSflasher } from './renderer/RFPLUS.js';
import { pgaManager, Flasher } from './renderer/pga.js';
import { TsunamiManager } from './renderer/tsunami.js';
import { WeatherManager } from './renderer/weather.js';
import { locations } from "./data/location.js";
import ui from './renderer/ui.js';
import { formatShindoTitle, shindo2float } from './renderer/utils/shindo.js';
import { emitConfigChange, onConfigChange } from './renderer/utils/configWatcher.js';


/*----------NTP----------*/
let ntpOffset = 0;
let receivedOffset = false;

window.time.onOffsetChanged((offset) => {
	if (Number.isFinite(offset)) {
		ntpOffset = offset;
		receivedOffset = true;
	}
});

try {
	const offset = await window.time.getOffset();
	if (!receivedOffset && Number.isFinite(offset)) {
		ntpOffset = offset;
	}
} catch (err) {
	console.warn('[NTP] 無法讀取初始 offset:', err);
}

function clockNow() {
	return Date.now() + ntpOffset;
}

async function login(username, password){
	return await window.auth.login(username, password);
}

/*----------初始化設定值以及變化監聽器----------*/
let cfg = await window.config.getAll();
console.log(cfg)
window.config.onChange((data) => {
  // data = { key, value }
  emitConfigChange(data);
});

// 建立三個純黑地圖

var bounds = L.latLngBounds(L.latLng(90, 360), L.latLng(-90, -180));

/*
var map_shakingArea = L.map('map_shakingArea', {
    maxBounds: bounds,
    maxBoundsViscosity: 1.0,
    zoomControl: false,
    attributionControl: false,
    zoomDelta: 0.1,
    minZoom: 3,
    maxZoom: 16
}).setView([23.7, 120.924610], 8);
*/

var map = L.map('mapid', {
    maxBounds: bounds,
    maxBoundsViscosity: 1.0,
    zoomControl: false,
    attributionControl: false,
    zoomDelta: 0.1,
    minZoom: 3,
    maxZoom: 16,
	preferCanvas: true
}).setView([23.7, 120.924610], 8);

var map2 = L.map('map2', {
    maxBounds: bounds,
    maxBoundsViscosity: 1.0,
    zoomControl: false,
    attributionControl: false,
    zoomDelta: 0.1,
    minZoom: 3,
    maxZoom: 16
}).setView([23.7, 120.924610], 8);

var map3 = L.map('map3', {
    maxBounds: bounds,
    maxBoundsViscosity: 1.0,
    zoomControl: false,
    attributionControl: false,
    zoomDelta: 0.1,
    minZoom: 3,
    maxZoom: 16
}).setView([23.7, 120.924610], 8);

// 地理資料
var town_line = {};
var country_list = ["基隆市", "臺北市", "新北市", "桃園市", "新竹縣", "新竹市", "苗栗縣", "臺中市", "彰化縣", "雲林縣", "嘉義縣", "嘉義市", "臺南市", "高雄市", "屏東縣", "臺東縣", "花蓮縣", "宜蘭縣", "澎湖縣", "金門縣", "連江縣", "南投縣"];
var geojson_list = {};

function loadMapJSON(url) {
	return $.ajax({ url, dataType: "json", async: true }).then(
		data => data,
		(_xhr, status, error) => {
			throw new Error(`地圖資料載入失敗 ${url} (${error || status})`);
		}
	);
}

var [country_geojson, town_ID_list, ...countyGeoJSON] = await Promise.all([
	loadMapJSON("json/TOWN_MOI.json"),
	loadMapJSON("json/Town_ID.json"),
	...country_list.map(county => loadMapJSON("json/countries/" + county + ".json"))
]);

for (const feature of country_geojson.features) {
	town_line[feature.properties.TOWNCODE] = feature;
}

country_list.forEach((county, index) => {
	geojson_list[county] = countyGeoJSON[index];
});

//panes

//panes
	map.createPane("RFPLUS_shindo_list_layer");
	map.createPane('eew_RF_shindo_list_layer');
	map.createPane('eew_tw_shindo_list_layer');
	map.createPane('countyline');
	map.createPane('wave_layer');
	map.createPane('shindo_icon_disconnected');
	map.createPane('shindo_icon_0');
	map.createPane('shindo_icon_0_0');
	map.createPane('shindo_icon_0_1');
	map.createPane('shindo_icon_0_2');
	map.createPane('shindo_icon_0_3');
	map.createPane('shindo_icon_1');
	map.createPane('shindo_icon_2');
	map.createPane('shindo_icon_3');
	map.createPane('shindo_icon_4');
	map.createPane('shindo_icon_5-');
	map.createPane('shindo_icon_5+');
	map.createPane('shindo_icon_6-');
	map.createPane('shindo_icon_6+');
	map.createPane('shindo_icon_7');
	map2.createPane('shindo_icon_0');
	map2.createPane('shindo_icon_1');
	map2.createPane('shindo_icon_2');
	map2.createPane('shindo_icon_3');
	map2.createPane('shindo_icon_4');
	map2.createPane('shindo_icon_5-');
	map2.createPane('shindo_icon_5+');
	map2.createPane('shindo_icon_6-');
	map2.createPane('shindo_icon_6+');
	map2.createPane('shindo_icon_7');
	map3.createPane('weather_warning_layers');
	map3.createPane('weather_warning_layers2');
	map3.createPane('typhoon_layer');
	map.getPane("eew_RF_shindo_list_layer").style.zIndex = 300;
	map.getPane("RFPLUS_shindo_list_layer").style.zIndex = 310;
	map.getPane('eew_tw_shindo_list_layer').style.zIndex = 410;
	map.getPane('countyline').style.zIndex = 420;
	map.getPane('wave_layer').style.zIndex = 450;
	map.getPane('shindo_icon_0').style.zIndex = 601;
	map.getPane('shindo_icon_disconnected').style.zIndex = 600;
	map.getPane('shindo_icon_0_0').style.zIndex = 601;
	map.getPane('shindo_icon_0_1').style.zIndex = 602;
	map.getPane('shindo_icon_0_2').style.zIndex = 603;
	map.getPane('shindo_icon_0_3').style.zIndex = 604;
	map.getPane('shindo_icon_1').style.zIndex = 605;
	map.getPane('shindo_icon_2').style.zIndex = 610;
	map.getPane('shindo_icon_3').style.zIndex = 615;
	map.getPane('shindo_icon_4').style.zIndex = 620;
	map.getPane('shindo_icon_5-').style.zIndex = 625;
	map.getPane('shindo_icon_5+').style.zIndex = 630;
	map.getPane('shindo_icon_6-').style.zIndex = 635;
	map.getPane('shindo_icon_6+').style.zIndex = 640;
	map.getPane('shindo_icon_7').style.zIndex = 645;
	map.getPane('wave_layer').style.zIndex = 450;
	map2.getPane('shindo_icon_0').style.zIndex = 600;
	map2.getPane('shindo_icon_1').style.zIndex = 605;
	map2.getPane('shindo_icon_2').style.zIndex = 610;
	map2.getPane('shindo_icon_3').style.zIndex = 615;
	map2.getPane('shindo_icon_4').style.zIndex = 620;
	map2.getPane('shindo_icon_5-').style.zIndex = 625;
	map2.getPane('shindo_icon_5+').style.zIndex = 630;
	map2.getPane('shindo_icon_6-').style.zIndex = 635;
	map2.getPane('shindo_icon_6+').style.zIndex = 640;
	map2.getPane('shindo_icon_7').style.zIndex = 645;
	map3.getPane('weather_warning_layers').style.zIndex = 430;
	map3.getPane('weather_warning_layers2').style.zIndex = 435;
	map3.getPane('typhoon_layer').style.zIndex = 440;

	//Layers
	var eew_tw_shindo_list_layer = L.layerGroup().addTo(map);
	$.getJSON("json/taiwan_ADB.geojson", function (r) {
		var countyline = L.layerGroup([L.geoJSON(r, { color: "#D0D0D0", weight: 1 ,pane:"countyline"})]).addTo(map);
		var countyline2 = L.layerGroup([L.geoJSON(r, { color: "#D0D0D0", weight: 1 })]).addTo(map2);
		var countyline3 = L.layerGroup([L.geoJSON(r, { color: "#D0D0D0", weight: 1 })]).addTo(map3);
	});
	await fetch('json/countries.geojson')
    .then(response => response.json())
    .then(data => {
        [map, map2, map3].forEach(targetMap => {
            L.geoJSON(data, {
				filter: function (feature) {
					return feature.properties.name !== 'Taiwan';
				},
                style: {
                    color: '#808080',
                    weight: 0.5,
                    opacity: 0.8,
                    fillColor: '#252525',
                    fillOpacity: 0
                }
            }).addTo(targetMap);
        });
    });
	
	var weather_warning_layers = L.layerGroup().addTo(map3);
	var typhoon_layer = L.layerGroup().addTo(map3);
	var distributedLayer = L.layerGroup();

// ----- managers ----- //
// EEW managers
let EEWTWmanager = new EEWTWManager(map,locations,town_ID_list,town_line,L,{
	onNewAlert:async (alert) => {
		Flasher.stop();
		RFPLUSflasher.stop();
		window.notify.send(
			"中央氣象署地震速報",
			`預計震度${formatShindoTitle(alert.localshindo)}，規模${alert.scale}`,
			`shindo_icon/selected/${alert.localshindo}.png`
		)
		if(await window.config.get("enable_window_popup")){
			window.windowControl.showMain();
		}
	},
	
	onAlertEnd: () => {
		if(EEWTWmanager.hasAlert() || RFPLUSmanager.hasAlert()){
			Flasher.stop();
		}else{
			Flasher.start();
		}

		if(EEWTWmanager.hasAlert()){
			RFPLUSflasher.stop();
			RFPLUSflasher.setState(false);
		}else{
			RFPLUSflasher.start();
		}
	}
});

// EEWJP manager
let EEWJPmanager = new EEWJPManager(map,locations,town_ID_list,town_line,L,{});

// RFPLUS manager
let RFPLUSmanager = new RFPLUSManager(map,locations,town_ID_list,town_line,L,{
	onNewAlert: async (alert) => {
		Flasher.stop();
		window.notify.send(
			"參與式進階地震預警(RFPLUS)",
			`預計震度${formatShindoTitle(alert.localshindo)}，規模${alert.scale}`,
			`shindo_icon/selected/${alert.localshindo}.png`
		)
		if(await window.config.get("enable_window_popup")){
			window.windowControl.showMain();
		}
	},
	onAlertEnd: () => {
		if(EEWTWmanager.hasAlert() || RFPLUSmanager.hasAlert()){
			Flasher.stop();
		}else{
			Flasher.start();
		}
	}
});

// ----- 震度圓動畫 ----- //
function tickAlerts() {
	if (!EEWTWmanager.hasAlert() &&
	    !EEWJPmanager.hasAlert() &&
	    !RFPLUSmanager.hasAlert()) return;

	const now = clockNow();
	EEWTWmanager.tick(now);
	EEWJPmanager.tick(now);
	RFPLUSmanager.tick(now);
}

let lastFrameAt = performance.now();
function animateAlerts() {
	lastFrameAt = performance.now();
	if (!document.hidden) tickAlerts();
	requestAnimationFrame(animateAlerts);
}
requestAnimationFrame(animateAlerts);

setInterval(() => {
	if (document.hidden || performance.now() - lastFrameAt > 150) {
		tickAlerts();
	}
}, 100);

// PGA manager
let PGAmanager = new pgaManager(map, L, {
	onStationSelect: (name) => {
        window.config.set("selected_station", name);
        // 或之後改成：
        // window.api.stationSelected(name)
    },
	onShindoReport: async (values) => {
		let url = await window.config.get("webhook_url_shindo_sokuho");
		let header =  await window.config.get("webhook_header_shindo_sokuho");
		let text = `>>> # ${header}\n`;
		const shindoGroups = new Map();
		for (const station of values) {
			if (!shindoGroups.has(station.maxShindo)) {
				shindoGroups.set(station.maxShindo, []);
			}
			shindoGroups.get(station.maxShindo).push(station);
		}

		const sortedShindos = Array.from(shindoGroups.keys()).sort((a, b) => {
			return shindo2float(b) - shindo2float(a);
		});

		for (const shindo of sortedShindos) {
			console.log(formatShindoTitle(shindo));
			text += ( formatShindoTitle(shindo) + "\n" )

			for (const station of shindoGroups.get(shindo)) {
				text += (station.cname + "\n")
				console.log(`${station.cname}`);
			}
		}

		window.webhook.send(url, text);
	}
});
PGAmanager.setShindoThreshold(await window.config.get("shindo_threshold"));
onConfigChange("shindo_threshold", async (value) => {
	PGAmanager.setShindoThreshold(value);
})
if(await window.config.get("enable_warningArea")){
	Flasher.start();
}else{
	Flasher.stop();
}
onConfigChange("enable_warningArea", async (value) => {
	if(value){
		Flasher.start();
	}else{
		Flasher.stop();
	}
})

// report renderer
mapRendererInitialize(map2, L);

// tsunami manager
let tsunamiManager = new TsunamiManager({
	openExternal: (url) => window.system.openExternal(url)
});

// weather manager
let weatherManager = new WeatherManager(geojson_list, locations, map3, L);
onConfigChange("enable_ty_analysis", async (value) => {
	weatherManager.setEnableTyAnalysis(value)
})

// common map
class CommonMapRenderer{
	constructor(map, leaflet){
		this.map = map;
        this.L = leaflet;
		this.home = this.L.marker([0, 0], { icon: this.L.icon({ iconUrl: "shindo_icon/house.png", iconSize: [10, 10] }), }).addTo(this.map);;
	}
	setHomeLatLon(location){
		this.home.setLatLng(location);
	}
}

const commonMapRenderer = new CommonMapRenderer(map, L);
commonMapRenderer.setHomeLatLon([cfg.user.lat, cfg.user.lon]);
onConfigChange('userlat', async (value) => {
	let cfg = await window.config.getAll();
	commonMapRenderer.setHomeLatLon([cfg.user.lat, cfg.user.lon]);
})
onConfigChange('userlon', async (value) => {
	let cfg = await window.config.getAll();
	commonMapRenderer.setHomeLatLon([cfg.user.lat, cfg.user.lon]);
})


//ws status
window.ws.onStatus((data) => {
	console.log(data)
	let status = data.status;
	if(status == "online"){
		document.getElementById("websocket_status").innerHTML = "已連線";
		document.getElementById("websocket_status").style.color = "green";
	}else if(status == "connecting"){
		document.getElementById("websocket_status").innerHTML = "連線中...";
		document.getElementById("websocket_status").style.color = "yellow";
	}else{
		document.getElementById("websocket_status").innerHTML = "斷線";
		document.getElementById("websocket_status").style.color = "red";
	}
})
window.ws.onPing((data) => {
	let ping = data.ping;
	let color = "green";
	if(ping > 1000){
		color = "red";
	}else if(ping > 750){
		color = "orange";
	}else if(ping > 500){
		color = "yellow";
	}
	document.getElementById("websocket_status").innerHTML = ping.toString() + "ms";
	document.getElementById("websocket_status").style.color = color;
})

//ws events
if (!window.ws) {
    console.error('window.ws not available');
}
window.ws.onEEWTW(async (data) => {
	const [enable, enableAudio, now] = await Promise.all([
		window.config.get("enable_eew_tw"),
		window.config.get("enable_tw_eew_sound"),
		clockNow()
	])
	if(enable && (now - data.time) < 180000){
		EEWTWmanager.handleAlert(cfg.user.lat,cfg.user.lon,data, {enableAudio});
	}
});
window.ws.onEEWJP(async (data) => {
	const [enable, now] = await Promise.all([
		window.config.get("enable_eew_jp"),
		clockNow()
	])
	if(enable && (now - data.time) < 180000){
		EEWJPmanager.handleAlert(cfg.user.lat,cfg.user.lon,data);
	}
});
window.ws.onEEWTEST(async (data) => {
	const [enable, enableAudio, now] = await Promise.all([
		window.config.get("enable_eew_test"),
		window.config.get("enable_tw_eew_sound"),
		clockNow()
	])
	if(enable && (now - data.time) < 180000){
		EEWTWmanager.handleAlert(cfg.user.lat,cfg.user.lon,data, {enableAudio});
	}
});
window.eq.onEEWsim(async (data) => {
	const [enable, enableAudio, now] = await Promise.all([
		window.config.get("enable_eew_tw"),
		window.config.get("enable_tw_eew_sound"),
		clockNow()
	])
	const unit = data.type;
	if(unit == "TWEEW" && (now - data.time) < 180000){
		EEWTWmanager.handleAlert(cfg.user.lat, cfg.user.lon, data, {enableAudio});
	}
	if(unit == "RFPLUS3" && (now - data.time) < 180000){
		RFPLUSmanager.handleAlert(cfg.user.lat, cfg.user.lon, data);
	}

})
window.ws.onRFPLUS3(async (data) => {
	const [enable, now] = await Promise.all([
		window.config.get("enable_RFPLUS"),
		clockNow()
	])
	if(enable && (now - data.time) < 180000){
		RFPLUSmanager.handleAlert(cfg.user.lat,cfg.user.lon,data);
	}
});

let data = {
                        "id":"1749301625",
                        "type":"RFPLUS3",
                        "time": Date.now(),
                        "center":{
                            "lat":24.818,//float
                            "lon":121.02,///float
                            "cname":"新竹縣竹北市",//float
                            "depth":10
                        },
                        "scale":5.123456789,
                        "rate":0,
                        "report_num":1,
                        "final":false
                    }
					let data2 = {
                        "id":"1749301625",
                        "type":"RFPLUS3",
                        "time": Date.now(),
                        "center":{
                            "lat":24.918,//float
                            "lon":121.011,///float
                            "cname":"新竹縣竹北市",//float
                            "depth":10
                        },
                        "scale":5.123456789,
                        "rate":0,
                        "report_num":2,
                        "final":false
                    }

//setTimeout(() => RFPLUSmanager.handleAlert(cfg.user.lat,cfg.user.lon,data),5000)
//setTimeout(() => RFPLUSmanager.handleAlert(cfg.user.lat,cfg.user.lon,data2),10000)


window.ws.onPGA(async (data) => {
	const [enable, selected] = await Promise.all([
		window.config.get("enable_PGA"),
		window.config.get("selected_station")
	]);

	if(!enable) return;
	/*
	for(let i = 0; i < data.data.length; i++){
		if(data.data[i].id == "6050_0026"){
			data.data[i].shindo_15 = "1"
		}
		if(data.data[i].id == "6050_0022"){
			data.data[i].shindo_15 = "1"
		}
		data.shake_alert = 1
	}
	*/
	PGAmanager.handle(data);
	PGAmanager.ui.update(data, selected);
});


window.ws.onTsunami(async (data) => {
	const [enable, now] = await Promise.all([
		window.config.get("enable_tsunami"),
		clockNow()
	]);
	if(!enable) return;
		
	tsunamiManager.handle(data, now);
});

window.ws.onWeather(async (data) => {
	if(await window.config.get("enable_weather")) weatherManager.updateWeather(data);
});
window.ws.onTyphoon(async (data) => {
	if(await window.config.get("enable_typhoon")) weatherManager.updateTyphoon(data);
});

window.ws.onReport((data) => {
    InfoUpdate_full_ws(data, async (id) => {
		// 取得震度分布的程式
		return await window.eq.getInfoDistribution(id);
	},
	{
		onUpdate: (info) => {
			window.notify.send(
				"地震報告",
				`${info.datetime} ${info.epicenter}發生規模${info.magnitude}地震，最大震度${formatShindoTitle(info.max_shindo)}`,
				`icon.png`
			)
		}
	});
});



//UI events
document.getElementById("nav_eew").addEventListener("click",() => {ui.switchPage("page1", map, map2, map3)})
document.getElementById("nav_report").addEventListener("click",() => {ui.switchPage("page2", map, map2, map3)})
document.getElementById("nav_weather").addEventListener("click",() => {ui.switchPage("page3", map, map2, map3)})
document.getElementById('page2').style.display = "none";
document.getElementById('page3').style.display = "none";
document.getElementById("nav_eew").style.borderBottomColor = "#00FFFF";

document.getElementById("login_btn").addEventListener("click",async () => {
	document.getElementById("login_btn").innerText = "登入中"
	let username = document.getElementById("email").value;
	let password = document.getElementById("password").value;
	let result = await login(username, password);
	if(!result){
		document.getElementById("login_failed").style.display = "block";
	}else{
		document.getElementById("login_failed").style.display = "none";
	}
	document.getElementById("login_btn").innerText = "登入";
})

window.system.onAgreePolicy((data) => {
	if(!data) ui.showPolicy();
})

document.getElementById("policyAgree").addEventListener("click",async () => {
	window.system.agreePolicy();
	ui.hidePolicy();
})
document.getElementById("policyDisagree").addEventListener("click",async () => {
	
})

ui.setUIopacity(cfg.system.opacity)
onConfigChange("opacity", async (value) => {
	ui.setUIopacity(value);
})

document.getElementById("policy_link").addEventListener("click", () => {
	window.system.openExternal("https://rptes.com/policy.html")
})

//時間
setInterval(() => {
	function formatTimestamp(timestamp) {
		const date = new Date(timestamp);

		const YYYY = date.getFullYear();
		const MM = String(date.getMonth() + 1).padStart(2, '0'); // 月份從0開始
		const dd = String(date.getDate()).padStart(2, '0');
		const hh = String(date.getHours()).padStart(2, '0');
		const mm = String(date.getMinutes()).padStart(2, '0');
		const ss = String(date.getSeconds()).padStart(2, '0');

		return `${YYYY}-${MM}-${dd} ${hh}:${mm}:${ss}`;
	}
	document.getElementById("nowDiv").innerHTML = formatTimestamp(clockNow());
},1000)

let closeBtn = document.querySelector('#setting');
let joinBtn = document.querySelector('#announcement');

closeBtn.addEventListener('click', () => {
    window.windowControl.showSetting();
});

joinBtn.addEventListener('click', () => {
	window.windowControl.showAnnouncement();
});

window.auth.onStatus(({ status }) => {
	if(status == "logged_out"){
		//showLogin();
	}else if(status == "logged_in"){
		ui.hideLogin()
	}
})

window.auth.onResult(({ status }) => {
	console.log(status)
	if(status == "success"){
		ui.hideLogin();
	}else{
		//showLogin()
	}
})

window.update.onStatus(({status, ver}) => {
	if(status == "New update available"){
		document.getElementById("ver").innerHTML = `<p style='color:white;position:absolute;right:0;bottom: 0;margin-bottom: 0;' onclick='downnewver()'>點擊此處下載更新</p>`;
	}else{
		document.getElementById("ver").innerHTML = "<p style='color:white;position:absolute;right:0;bottom: 0;margin-bottom: 0;'>目前為最新版本</p>";
	}
})

window.renderer.ready();


