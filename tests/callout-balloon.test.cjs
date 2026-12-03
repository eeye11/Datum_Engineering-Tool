const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {bootApp,whenReady}=require('./helpers/boot-app.cjs');
const {locate}=require('./helpers/source-path.cjs');
const {window,document,error}=bootApp();if(error)throw error;
let state,model,annotate,body,marker;
before(async()=>{
 await whenReady();state=require(locate('editor-state.js')).drawingState;
 model=require(locate('drawing-state.js')).default;annotate=require(locate('annotate-model.js')).default;
 state.objects=[];state.camera={zoom:1,panX:0,panY:0};
 const c=document.querySelector('.drawing-canvas');
 Object.defineProperties(c,{clientWidth:{value:900,configurable:true},clientHeight:{value:600,configurable:true}});
 c.getBoundingClientRect=()=>({left:0,top:0,width:900,height:600});
 c.setPointerCapture=()=>{};c.hasPointerCapture=()=>false;c.releasePointerCapture=()=>{};
 const before=model.snapshotDrawing(state);
 body=model.addObject(state,model.geometryFactories.rectangle({x:0,y:40},100,40));
 model.commitDrawingChange(state,before);await Promise.resolve();
});
after(()=>window.close());
const live=()=>state.objects.find(o=>o.id===marker.id);
function event(point){const p=model.engineeringToScreen(point,{width:900,height:600},state);return{pointerId:19,button:0,clientX:p.x,clientY:p.y,shiftKey:false};}
test('Leader is removed; a two-click Callout creates an editable numbered balloon at the chosen endpoint',async()=>{
 const groups=require(locate('tools.js')).annotateToolGroups;
 assert.equal(groups.flatMap(g=>g.tools).some(t=>t.id==='leader'),false);
 model.setActiveTool(state,'callout');
 const gestures=require(locate('creation-drag.js'));
 const clicks=require(locate('canvas-click.js'));
 const first=event({x:0,y:20});
 assert.equal(gestures.beginCreationDrag(first),true);
 assert.equal(gestures.finishCreationDrag(first),false,'a plain first click must reach the callout click handler');
 assert.equal(state.activeTool,'callout');
 clicks.handleCanvasClick(first);
 assert.equal(state.interaction.annotateStage,'anchor');
 const second=event({x:-30,y:60});
 assert.equal(gestures.beginCreationDrag(second),true);
 assert.equal(gestures.finishCreationDrag(second),false);
 clicks.handleCanvasClick(second);
 await new Promise(resolve=>setTimeout(resolve,20));
 marker=state.objects.find(o=>o.annotateKind==='callout');assert.ok(marker);
 assert.equal(marker.text,'1');assert.equal(marker.style.arrowhead,'closed');assert.equal(marker.style.align,'center');
 assert.deepEqual(marker.geometry.position,{x:-30,y:60});assert.deepEqual(marker.geometry.end,{x:-30,y:60});
 assert.equal(marker.targetFeatureId,body.id);assert.equal(marker.anchorRef.featureId,body.id);
 /* The Callout tool stays armed after placing one; Escape or empty canvas ends it. */
 assert.equal(state.activeTool,'callout');
 /*
  * THE BALLOON'S TEXT IS TYPED ON THE DRAWING, IN A TEXT BOX.
  *
  * There is no popup and no second editor: the callout opens the shared note
  * field, mounted INSIDE the canvas at the balloon's own point - the same box a
  * note is written in.
  */
 const field=()=>document.querySelector('.drawing-note-entry')||document.querySelector('.drawing-label-entry');
 const input=field().querySelector('#noteText');assert.ok(input);assert.equal(document.activeElement,input);
 assert.equal(field().dataset.mountedOn,'body','the field is pinned to the window, over the sheet');
 input.value='A';input.dispatchEvent(new window.Event('input',{bubbles:true}));assert.equal(live().text,'A');
 input.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 assert.equal(field(),null);
});
test('the arrow follows a moved and resized reference, while the balloon stays put',()=>{
 const previous=model.snapshotDrawing(state);
 body.geometry.position.x+=20;body.geometry.width=150;body.geometry.height=80;
 model.commitDrawingChange(state,previous);
 /*
  * THE BALLOON'S TIP STAYS ATTACHED TO THE BODY.
  *
  * The body moved 20 to the right and grew, so the attachment follows it - in
  * both axes, because the attachment is a place ON the body rather than a
  * fixed row. The balloon itself (the marker's own position) is unchanged.
  */
 assert.deepEqual(live().geometry.start,{x:20,y:5});
 assert.deepEqual(live().geometry.end,{x:-30,y:60});
});
test('dragging the balloon moves only the box; dragging the arrow tip reattaches it',()=>{
 const drag=require(locate('drag.js'));
 model.setActiveTool(state,'select');model.selectObject(state,marker.id);
 const start={...live().geometry.end},attachment={...live().geometry.start};
 assert.equal(drag.beginManipulationDrag(event(start)),true);
 drag.updateManipulationDrag(event({x:start.x-15,y:start.y+10}));
 drag.finishManipulationDrag(event({x:start.x-15,y:start.y+10}));
 assert.deepEqual(live().geometry.start,attachment);
 assert.ok(Math.abs(live().geometry.end.x-(start.x-15))<1e-7);
 assert.deepEqual(live().geometry.position,live().geometry.end);
 const target=model.addObject(state,model.geometryFactories.line({x:-80,y:0},{x:-80,y:40}));
 const tip={...live().geometry.start};
 assert.equal(drag.beginManipulationDrag(event(tip)),true);
 drag.updateManipulationDrag(event({x:-80,y:20}));drag.finishManipulationDrag(event({x:-80,y:20}));
 assert.equal(live().anchorRef.featureId,target.id);assert.equal(live().targetFeatureId,target.id);
 assert.deepEqual(live().geometry.start,{x:-80,y:20});
});
test('the balloon movement handle leaves its label visible and moves without jumping',()=>{
 const handles=require(locate('handles.js')).editableHandlesFor(live());
 const handle=handles.find(item=>item.kind==='annotate-endpoint');
 const end={...live().geometry.end},tip={...live().geometry.start};
 assert.ok(Math.hypot(handle.point.x-end.x,handle.point.y-end.y)>3,'the handle must not cover the marker text');
 const drag=require(locate('drag.js'));model.selectObject(state,marker.id);
 assert.equal(drag.beginManipulationDrag(event(handle.point)),true);
 const next={x:handle.point.x+5,y:handle.point.y+8};
 drag.updateManipulationDrag(event(next));drag.finishManipulationDrag(event(next));
 assert.ok(Math.abs(live().geometry.end.x-end.x-5)<1e-7);
 assert.ok(Math.abs(live().geometry.end.y-end.y-8)<1e-7);
 assert.deepEqual(live().geometry.start,tip);
});
test('interior rectangle and circle attachments follow resize and rotation',()=>{
 const {calloutReferenceAt,resolveCalloutReference}=require(locate('callout-reference.js'));
 const rect=model.geometryFactories.rectangle({x:200,y:100},80,40);
 const local={objects:[rect],camera:{zoom:1}};
 const ref=calloutReferenceAt({x:220,y:85},local);
 assert.equal(ref.kind,'rectangle-point');
 rect.geometry.width=160;rect.geometry.height=80;
 assert.deepEqual(resolveCalloutReference(ref,local),{x:240,y:70});
 rect.geometry.rotation=90;
 const rotated=resolveCalloutReference(ref,local);assert.ok(Math.abs(rotated.x-270)<1e-7);assert.ok(Math.abs(rotated.y-20)<1e-7);
 const circle=model.geometryFactories.circle({x:-200,y:-100},20);local.objects=[circle];
 const circular=calloutReferenceAt({x:-200+20/Math.sqrt(2),y:-100+20/Math.sqrt(2)},local);
 assert.equal(circular.kind,'circle-point');circle.geometry.radius=40;
 const moved=resolveCalloutReference(circular,local);
 assert.ok(Math.abs(moved.x-(-200+40/Math.sqrt(2)))<1e-7);
});
test('content and references persist, missing references are reported, and source draws a boxed arrow',()=>{
 const saved=JSON.parse(model.serializeDrawing(state));
 assert.deepEqual(saved.objects.find(o=>o.id===marker.id).anchorRef,live().anchorRef);
 const source=require(locate('annotations.js')).annotationSourceWriter(live());
 assert.ok(source.includes('<{Latex}-'),source);assert.ok(source.includes('fill=white'),source);assert.ok(source.includes('rectangle'),source);assert.ok(source.includes('{A}'),source);
 const ref=live().targetFeatureId;state.objects=state.objects.filter(o=>o.id!==ref);
 model.refreshDerivedFeatures(state);assert.equal(live().referenceMissing,true);
 const schema=require(locate('feature-schema.js'));assert.equal(schema.readField(live(),'calloutReference'),'Missing reference');
});
