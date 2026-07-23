(()=>{"use strict";
const $=id=>document.getElementById(id), sids=Object.keys(SIM_MAP.sensors), eids=Object.keys(SIM_MAP.exits), rids=["R1","R2","R3","R4","R5","R6"], actualIds=["A1","A2","A3","A4"];
const st={models:{},ready:false,test:false,testN:0,testTimer:null,refreshTimer:null,values:{"0":{},"10":{},"20":{},"30":{}},routes:{},payload:null,inferenceCount:0,lastInference:null,predictionMode:"대체값",selectionMode:"normal",fireZone:null,activeTab:"simulation"};
const sm={},em={};let myLocationMarker=null,fireLocationMarker=null;
function color(v){return v<25?"#2ba86c":v<50?"#e2b735":v<80?"#e98539":"#d53d3d"}
function status(x,age){$("badge").textContent=x;$("badge").className="badge "+(x==="LIVE"?"live":x==="DELAY"?"delay":"no");$("last").textContent=age==null?"수신 기록 없음":`데이터 나이 ${age.toFixed(1)}초`}
function msg(t){$("msg").textContent=t}
function build(){
 $("start").innerHTML=sids.map(x=>`<option ${x==="S20"?"selected":""}>${x}</option>`).join("");
 rids.forEach(x=>{let d=document.createElement("div");d.className="realcard";d.id="r-"+x;d.innerHTML=`<span>${x}</span><strong>0.0</strong><small>위험도</small>`;$("realCards").appendChild(d)});
 sids.forEach(x=>{let p=SIM_MAP.sensors[x],b=document.createElement("button");b.className="sensor";b.textContent=x.slice(1);b.style.left=p.x+"%";b.style.top=p.y+"%";b.dataset.sensorId=x;b.title=`${x} 선택`;b.addEventListener("click",(event)=>{event.stopPropagation()});$("sensorLayer").appendChild(b);sm[x]=b;let c=document.createElement("div");c.className="virtualcard";c.id="v-"+x;c.innerHTML=`<strong>${x}</strong><span>0.0</span>`;$("virtualCards").appendChild(c)});
 eids.forEach(x=>{let p=SIM_MAP.exits[x],d=document.createElement("div");d.className="exitmark";d.textContent=x;d.style.left=p.x+"%";d.style.top=p.y+"%";$("exitLayer").appendChild(d);em[x]=d});
 $("routes").innerHTML=["0","10","20","30"].map(h=>`<article><span>${h==="0"?"현재":h+"초 뒤"}</span><strong id="re${h}">-</strong><p id="rp${h}">-</p></article>`).join("");
 actualIds.forEach((id,i)=>{let d=document.createElement("div");d.className="realcard";d.id="actual-"+id;d.innerHTML=`<span>${id}</span><strong>0.0</strong><small>알코올 위험도</small>`;$("actualAlcoholCards").appendChild(d)});
}



function switchTab(tabName){
 st.activeTab=tabName;
 const simActive=tabName==="simulation";
 $("simulationTab").classList.toggle("active",simActive);
 $("realTab").classList.toggle("active",!simActive);
 $("tabBtnSimulation").classList.toggle("active",simActive);
 $("tabBtnReal").classList.toggle("active",!simActive);

 document.querySelectorAll(".simOnly").forEach(el=>{
  el.classList.toggle("hiddenControl",!simActive);
 });

 const startLabel=$("startLabel");
 const horizonLabel=$("horizonLabel");
 if(startLabel) startLabel.classList.toggle("hiddenControl",!simActive);
 if(horizonLabel) horizonLabel.classList.toggle("hiddenControl",!simActive);

 if(!simActive){
  setSelectionMode("normal");
 }
}

function pickNumber(...values){
 for(const v of values){
  const n=Number(v);
  if(Number.isFinite(n)) return n;
 }
 return 0;
}

function actualSensorValue(payload,index){
 const actualKey=actualIds[index];
 const fallbackKey="R"+(index+1);
 return pickNumber(
  payload?.actual_sensors?.[actualKey],
  payload?.sensors?.[actualKey],
  payload?.sensors?.[fallbackKey],
  payload?.raw?.[actualKey],
  payload?.raw?.[fallbackKey]
 );
}

function actualFlameDetected(payload){
 const candidates=[
  payload?.flame?.F1,
  payload?.actual_flame?.F1,
  payload?.sensors?.F1,
  payload?.flame_detected,
  payload?.flameDetected,
  payload?.fire_detected
 ];
 for(const c of candidates){
  if(c===true) return true;
  if(c===false) return false;
  if(typeof c==="number") return c>0;
  if(typeof c==="string"){
   const t=c.trim().toLowerCase();
   if(["true","on","detected","1","yes"].includes(t)) return true;
   if(["false","off","none","0","no"].includes(t)) return false;
  }
 }
 return false;
}

function renderActualTab(payload){
 actualIds.forEach((id,index)=>{
  const value=actualSensorValue(payload,index);
  const card=$("actual-"+id);
  if(card){
   card.style.borderTopColor=color(value);
   card.querySelector("strong").textContent=value.toFixed(1);
  }
 });

 const flameOn=actualFlameDetected(payload);
 $("actualFlameStatus").textContent=flameOn?"감지":"미감지";
 $("actualMode").textContent=payload?.test_mode?"시험 입력":"ESP32 실제 입력";
 $("actualDevice").textContent=payload?.device_id||"-";
 $("actualRssi").textContent=`RSSI: ${payload?.wifi_rssi ?? "-"}`;
 $("actualTime").textContent=payload?.server_time?new Date(payload.server_time).toLocaleString("ko-KR"):"-";
 $("actualAge").textContent=`데이터 나이 ${Number(payload?.age_seconds||0).toFixed(1)}초`;

 const flameCard=$("actualFlameCard");
 flameCard.classList.toggle("on",flameOn);
 flameCard.classList.toggle("off",!flameOn);
 $("actualFlameCardValue").textContent=flameOn?"감지":"미감지";
}
function setSelectionMode(mode){
 st.selectionMode=mode;
 const labels={
  normal:"일반",
  myLocation:"내 위치 선택",
  fireLocation:"발화 위치 선택"
 };
 $("selectionModeLabel").textContent=labels[mode]||"일반";
 $("selectionGuide").className="selectionGuide "+(
  mode==="myLocation"?"selectingLocation":
  mode==="fireLocation"?"selectingFire":""
 );
 document.body.classList.toggle("mapSelectionActive",mode!=="normal");
}

function createSpecialMarker(type,sensorId){
 const p=SIM_MAP.sensors[sensorId];
 if(!p)return null;

 const marker=document.createElement("div");
 marker.className=type==="fire"?"specialMarker fireLocationMarker":"specialMarker myLocationMarker";
 marker.style.left=p.x+"%";
 marker.style.top=p.y+"%";

 if(type==="fire"){
  marker.innerHTML='<div class="fireIcon">🔥</div><div class="markerLabel">발화 '+sensorId+'</div>';
 }else{
  marker.innerHTML='<div class="pinIcon">●</div><div class="pinStem"></div><div class="markerLabel">내 위치 '+sensorId+'</div>';
 }

 $("specialMarkerLayer").appendChild(marker);
 return marker;
}

function updateSpecialMarkers(){
 if(myLocationMarker)myLocationMarker.remove();
 if(fireLocationMarker)fireLocationMarker.remove();

 myLocationMarker=createSpecialMarker("location",$("start").value);

 if(st.fireZone){
  fireLocationMarker=createSpecialMarker("fire",st.fireZone);
  $("fireSummary").textContent=st.fireZone;
 }else{
  $("fireSummary").textContent="선택 안 함";
 }
}

async function handleMapSensorClick(sensorId){
 if(st.selectionMode==="myLocation"){
  $("start").value=sensorId;
  localStorage.setItem("fd_start",sensorId);
  setSelectionMode("normal");
  updateSpecialMarkers();
  if(st.fireZone){
   calc();
   render(st.payload?.sensors||{});
   msg(`내 위치를 ${sensorId}로 설정하고 경로를 다시 계산했습니다.`);
  }else{
   st.routes={};
   render(st.payload?.sensors||{});
   msg(`내 위치를 ${sensorId}로 설정했습니다. 이제 발화 위치를 선택하세요.`);
  }
  return;
 }

 if(st.selectionMode==="fireLocation"){
  st.fireZone=sensorId;
  st.testN=0;
  localStorage.setItem("fd_fire",sensorId);
  setSelectionMode("normal");
  updateSpecialMarkers();

  if(st.test){
   await process(testPayload(),true);
  }else{
   await rebuildFromSelectedFire();
  }

  msg(`발화 위치를 ${sensorId}로 설정하고 대피 경로를 다시 계산했습니다.`);
  return;
 }
}

function clearFireLocation(){
 st.fireZone=null;
 st.testN=0;
 localStorage.removeItem("fd_fire");
 updateSpecialMarkers();

 st.values["0"]={};
 st.values["10"]={};
 st.values["20"]={};
 st.values["30"]={};
 st.routes={};

 $("pathLayer").innerHTML="";
 Object.values(em).forEach(x=>x.classList.remove("recommended"));

 render(st.payload?.sensors||{});
 msg("발화 위치를 해제했습니다. 발화 위치를 다시 선택하기 전까지 경로 안내를 보류합니다.");
}

function graphDistanceFromFire(sensorId){
 if(!st.fireZone)return Infinity;
 const distances=PathFinder.graphDistances(st.fireZone);
 return distances[sensorId]??Infinity;
}
async function loadModels(){
 try{
  for(const h of ["10","20","30"]){
   st.models[h]=await tf.loadLayersModel(DASHBOARD_CONFIG.modelPaths[h]);
   const inputShape=st.models[h].inputs[0].shape;
   const outputShape=st.models[h].outputs[0].shape;
   if(inputShape.at(-1)!==30||outputShape.at(-1)!==30)throw Error(`${h}초 모델 입출력 크기가 30이 아닙니다.`);
  }
  st.ready=true;st.predictionMode="TensorFlow.js";
  $("model").textContent="작동 중";
  $("modelDetail").textContent="3개 모델 로드 · 실제 추론 대기";
  updateAiDiagnostics();
 }catch(e){
  st.ready=false;st.predictionMode="현재값 복사";
  $("model").textContent="모델 없음";
  $("modelDetail").textContent="미래값은 현재값 복사";
  msg("5단계 모델이 없어서 TensorFlow 예측을 하지 않습니다. 현재·10·20·30초 값이 동일하게 표시됩니다.");
  updateAiDiagnostics();
  console.error(e);
 }
}
function interp(real){let out={};sids.forEach(id=>{let p=SIM_MAP.sensors[id],sum=0,ws=0;rids.forEach(r=>{let a=SIM_MAP.sensors[DASHBOARD_CONFIG.realSensorAnchors[r]],d=Math.hypot(p.x-a.x,p.y-a.y),w=1/Math.pow(d+3,2);sum+=(+real[r]||0)*w;ws+=w});out[id]=Math.max(0,Math.min(100,Math.round(sum/ws*10)/10))});return out}

function applySelectedFireRisk(baseValues, elapsedSeconds=0){
 const result={...baseValues};

 if(!st.fireZone){
  return result;
 }

 const distances=PathFinder.graphDistances(st.fireZone);

 sids.forEach(id=>{
  const graphDistance=distances[id];

  if(graphDistance===undefined){
   return;
  }

  // 발화 지점에서 복도 한 구간당 약 4초 후 위험이 전달된다고 가정합니다.
  const arrivalTime=graphDistance*4;
  const fireAge=elapsedSeconds-arrivalTime;

  let fireRisk=0;

  if(id===st.fireZone){
   fireRisk=100;
  }else if(fireAge>=0){
   fireRisk=Math.min(
    100,
    22+78/(1+Math.exp(-(fireAge-5)/2.7))
   );
  }else{
   // 아직 연기가 도달하지 않은 구간도 발화 지점과 가까우면 약한 선행 위험을 줍니다.
   fireRisk=Math.max(0,20-graphDistance*4);
  }

  result[id]=Math.max(
   Number(result[id]||0),
   Math.round(fireRisk*10)/10
  );
 });

 return result;
}

async function rebuildFromSelectedFire(){
 if(!st.fireZone){
  st.values["0"]={};
  st.values["10"]={};
  st.values["20"]={};
  st.values["30"]={};
  st.routes={};
  render(st.payload?.sensors||{});
  return;
 }

 const real=st.payload?.sensors||{};
 const interpolated=interp(real);

 // 시험 모드는 경과 시간에 따라 발화 확산을 반영합니다.
 // 실제 데이터 모드는 현재 선택 시점의 발화를 즉시 강한 위험으로 반영합니다.
 const elapsed=st.test?st.testN*2:8;

 st.values["0"]=applySelectedFireRisk(interpolated,elapsed);
 await predict(st.values["0"]);

 // 미래 예측 결과에도 발화 확산 최소 위험도를 다시 씌웁니다.
 st.values["10"]=applySelectedFireRisk(st.values["10"],elapsed+10);
 st.values["20"]=applySelectedFireRisk(st.values["20"],elapsed+20);
 st.values["30"]=applySelectedFireRisk(st.values["30"],elapsed+30);

 calc();
 render(real);
}
async function predict(cur){
 let input=tf.tensor2d([sids.map(x=>cur[x]/100)],[1,30]);
 try{
  for(const h of ["10","20","30"]){
   if(!st.ready){st.values[h]={...cur};continue}
   const o=st.models[h].predict(input);
   const a=await o.data();
   st.values[h]={};
   sids.forEach((x,i)=>st.values[h][x]=Math.max(0,Math.min(100,Math.round(a[i]*1000)/10)));
   o.dispose();
  }
  if(st.ready){
   st.inferenceCount+=1;
   st.lastInference=new Date();
   st.predictionMode="TensorFlow.js";
   $("modelDetail").textContent=`실제 추론 ${st.inferenceCount}회 완료`;
  }else{
   st.predictionMode="현재값 복사";
  }
  updateAiDiagnostics();
 }finally{input.dispose()}
}
function calc(){
 if(!st.fireZone){
  st.routes={};
  return;
 }

 ["0","10","20","30"].forEach(h=>{
  st.routes[h]=PathFinder.findSafestExit(
   $("start").value,
   st.values[h]||{}
  );
 });
}
function draw(r){
 $("pathLayer").innerHTML="";
 Object.values(em).forEach(x=>x.classList.remove("recommended"));
 if(!r?.path?.length)return;
 const expanded=PathFinder.expandPath(r.path);
 const pts=expanded.map(p=>`${p.x},${p.y}`).join(" ");
 const l=document.createElementNS("http://www.w3.org/2000/svg","polyline");
 l.setAttribute("points",pts);
 l.setAttribute("class","routeLine");
 $("pathLayer").appendChild(l);
 em[r.exit]?.classList.add("recommended");
}
function render(real={}){rids.forEach(x=>{let v=+real[x]||0,c=$("r-"+x);c.style.borderTopColor=color(v);c.querySelector("strong").textContent=v.toFixed(1)});let h=$("horizon").value,v=st.values[h]||{},r=st.routes[h];sids.forEach(x=>{let n=+v[x]||0;sm[x].style.background=color(n);sm[x].classList.toggle("current",x===$("start").value);let c=$("v-"+x);c.style.borderTopColor=color(n);c.querySelector("span").textContent=n.toFixed(1)});let lab=h==="0"?"현재":h+"초 뒤";$("shown").textContent=lab;$("mapHorizon").textContent=lab;if(!st.fireZone){
 $("exit").textContent="대기";
 $("route").textContent="발화 위치를 먼저 선택하세요.";
 draw(null);
}else{
 $("exit").textContent=r?.exit||"없음";
 $("route").textContent=r?.path?.join(" → ")||"안전한 경로 없음";
 draw(r);
}["0","10","20","30"].forEach(x=>{
 if(!st.fireZone){
  $("re"+x).textContent="대기";
  $("rp"+x).textContent="발화 위치 선택 전";
 }else{
  $("re"+x).textContent=st.routes[x]?.exit||"없음";
  $("rp"+x).textContent=st.routes[x]?.path?.join(" → ")||"안전한 경로 없음";
 }
});updateSpecialMarkers()}
function maxPredictionDifference(h){
 const current=st.values["0"]||{},future=st.values[h]||{};
 return Math.max(...sids.map(id=>Math.abs((future[id]||0)-(current[id]||0))));
}
function updateAiDiagnostics(){
 if(!$("aiDiag"))return;
 $("aiLoaded").textContent=st.ready?"성공 · 3개":"실패 · 0개";
 $("aiSource").textContent=st.test?"시험 입력값":"실제 센서 입력값";
 $("aiMethod").textContent=st.ready?"TensorFlow.js predict()":"현재값 복사";
 $("aiCount").textContent=st.inferenceCount+"회";
 $("aiLast").textContent=st.lastInference?st.lastInference.toLocaleTimeString("ko-KR"):"없음";
 $("aiDelta").textContent=st.ready?
   `10초 ${maxPredictionDifference("10").toFixed(1)} · 20초 ${maxPredictionDifference("20").toFixed(1)} · 30초 ${maxPredictionDifference("30").toFixed(1)}`:
   "모두 0.0 (AI 미작동)";
}
async function verifyAi(){
 if(!st.ready){
  msg("AI 검증 실패: 모델이 로드되지 않았습니다. models 폴더를 확인하세요.");
  return;
 }
 try{
  const before=st.inferenceCount;
  const sample={};
  sids.forEach((id,i)=>sample[id]=Math.min(100,i*3.1));
  await predict(sample);
  const shapes=["10","20","30"].map(h=>st.models[h].outputs[0].shape.at(-1));
  if(shapes.every(x=>x===30)&&st.inferenceCount===before+1){
   msg(`AI 검증 성공: 3개 모델 모두 출력 30개, 실제 추론 ${st.inferenceCount}회.`);
  }else{
   throw Error("출력 크기 또는 추론 횟수가 올바르지 않습니다.");
  }
 }catch(e){
  msg("AI 검증 실패: "+e.message);
 }
}
async function process(p,test){
 st.payload=p;
 let real={};
 rids.forEach(x=>real[x]=+p.sensors?.[x]||0);

 const interpolated=interp(real);

 if(st.fireZone){
  const elapsed=test?st.testN*2:8;
  st.values["0"]=applySelectedFireRisk(interpolated,elapsed);
  await predict(st.values["0"]);
  st.values["10"]=applySelectedFireRisk(st.values["10"],elapsed+10);
  st.values["20"]=applySelectedFireRisk(st.values["20"],elapsed+20);
  st.values["30"]=applySelectedFireRisk(st.values["30"],elapsed+30);
  calc();
 }else{
  // 발화 위치가 없을 때는 위험도는 표시하되 대피 경로는 안내하지 않습니다.
  st.values["0"]=interpolated;
  await predict(st.values["0"]);
  st.routes={};
 }

 render(real);
 renderActualTab(p);
 $("device").textContent=p.device_id||"-";
 $("rssi").textContent="RSSI: "+(p.wifi_rssi??"-");
 $("serverTime").textContent=p.server_time?new Date(p.server_time).toLocaleString("ko-KR"):"-";
 $("age").textContent=(+p.age_seconds||0).toFixed(1)+"초";
 $("seq").textContent=p.sequence??"-";
 $("mode").textContent=test?"시험 데이터":"실제 데이터";
 status(p.status||"LIVE",+p.age_seconds||0);
 updateAiDiagnostics();
}
async function fetchNow(){if(st.test)return;let u=$("api").value.trim().replace(/\/+$/,"");if(!u){msg("Apps Script 주소를 입력하세요.");return}try{let sep=u.includes("?")?"&":"?",r=await fetch(u+sep+"action=latest",{cache:"no-store"}),p=await r.json();if(!p.ok)throw Error(p.error||"응답 오류");await process(p,false);msg("최신 센서값을 받았습니다.")}catch(e){status("NO DATA",null);msg("수신 실패: "+e.message)}}
function testPayload(){
 st.testN++;
 const t=st.testN;
 const sensors={};

 rids.forEach((rid,index)=>{
  const anchor=DASHBOARD_CONFIG.realSensorAnchors[rid];

  if(st.fireZone){
   const distance=graphDistanceFromFire(anchor);
   const arrival=distance*2.2;
   const elapsed=t*2;

   let value=5+index*1.2;

   if(elapsed>=arrival){
    const fireAge=elapsed-arrival;
    value=12+88/(1+Math.exp(-(fireAge-5)/2.5));
   }

   sensors[rid]=Math.max(0,Math.min(100,Math.round(value*10)/10));
  }else{
   sensors[rid]=Math.min(100,8+(index+1)*2+t*(0.25+index*0.18));
  }
 });

 return{
  ok:true,status:"LIVE",age_seconds:.2,
  server_time:new Date().toISOString(),
  device_id:"TEST-ESP32",sequence:t,wifi_rssi:-48,
  fire_zone:st.fireZone,
  sensors
 };
}
function startTest(){stopTest();st.test=true;st.testN=0;updateAiDiagnostics();let run=()=>process(testPayload(),true);run();st.testTimer=setInterval(run,2000);msg("시험 데이터 실행 중")}
function stopTest(){clearInterval(st.testTimer);st.testTimer=null;st.test=false;$("mode").textContent="실제 데이터";updateAiDiagnostics()}
function save(){localStorage.setItem("fd_api",$("api").value.trim());localStorage.setItem("fd_start",$("start").value);localStorage.setItem("fd_refresh",$("refresh").value);if(st.fireZone)localStorage.setItem("fd_fire",st.fireZone);refreshTimer();msg("설정을 저장했습니다.")}
function refreshTimer(){clearInterval(st.refreshTimer);let n=+$("refresh").value;if(n)st.refreshTimer=setInterval(fetchNow,n)}
function download(){let heads=["sensor_id","current","t10","t20","t30"],rows=sids.map(x=>[x,st.values["0"][x]??"",st.values["10"][x]??"",st.values["20"][x]??"",st.values["30"][x]??""]);let csv="\uFEFF"+heads.join(",")+"\n"+rows.map(x=>x.join(",")).join("\n"),u=URL.createObjectURL(new Blob([csv],{type:"text/csv"})),a=document.createElement("a");a.href=u;a.download="fire_dashboard_snapshot.csv";a.click();setTimeout(()=>URL.revokeObjectURL(u),500)}
function events(){
 // SVG나 다른 지도 레이어가 위에 있어도 센서 버튼 클릭을 우선 처리합니다.
 $("mapArea").addEventListener("click",(event)=>{
  const sensorButton=event.target.closest?.(".sensor");
  if(!sensorButton)return;
  const sensorId=sensorButton.dataset.sensorId;
  if(sensorId)handleMapSensorClick(sensorId);
 },true);

 $("save").onclick=save;
 $("fetch").onclick=fetchNow;
 $("tabBtnSimulation").onclick=()=>switchTab("simulation");
 $("tabBtnReal").onclick=()=>switchTab("real");
 $("selectMyLocation").onclick=()=>setSelectionMode(
  st.selectionMode==="myLocation"?"normal":"myLocation"
 );
 $("selectFireLocation").onclick=()=>setSelectionMode(
  st.selectionMode==="fireLocation"?"normal":"fireLocation"
 );
 $("clearFireLocation").onclick=clearFireLocation;
 $("test").onclick=startTest;
 $("stop").onclick=()=>{stopTest();msg("시험 모드를 중지했습니다.")};
 $("horizon").onchange=()=>render(st.payload?.sensors||{});
 $("start").onchange=()=>{
  localStorage.setItem("fd_start",$("start").value);
  updateSpecialMarkers();

  if(st.fireZone){
   calc();
  }else{
   st.routes={};
  }

  render(st.payload?.sensors||{});
 };
 $("refresh").onchange=refreshTimer;
 $("download").onclick=download;
 $("verifyAi").onclick=verifyAi;
}
async function init(){
 build();
 $("api").value=localStorage.getItem("fd_api")||DASHBOARD_CONFIG.apiUrl;
 $("start").value=localStorage.getItem("fd_start")||"S20";
 $("refresh").value=localStorage.getItem("fd_refresh")||"5000";
 st.fireZone=localStorage.getItem("fd_fire")||null;
 events();
 switchTab("simulation");
 setSelectionMode("normal");
 updateSpecialMarkers();
 renderActualTab({});
 refreshTimer();
 await loadModels();
 if($("api").value)fetchNow();
}
init();
})();