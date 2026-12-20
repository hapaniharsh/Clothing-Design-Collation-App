import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { IconButton, Modal } from '../components';
import type { Design } from '../model';
import './ProductGallery.css';

export function ProductGallery({design,children}:{design:Design;children:ReactNode}) {
  const photos=[{src:design.image,alt:design.name+', original embroidery design'},...(design.gallery??[])];
  const [index,setIndex]=useState(0);
  const [open,setOpen]=useState(false);
  const [zoom,setZoom]=useState(1);
  const touch=useRef<{x:number;y:number}|null>(null);
  const current=photos[index];
  const pan=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const view=pan.current;
    if(!view) return;
    view.scrollLeft=(view.scrollWidth-view.clientWidth)/2;
    view.scrollTop=(view.scrollHeight-view.clientHeight)/2;
  },[zoom,index]);
  function select(next:number) {
    setZoom(1);
    setIndex((next+photos.length)%photos.length);
  }
  const controls=<div className="gallery-controls">
    <IconButton label="Previous image" onClick={()=>select(index-1)}><ChevronLeft/></IconButton>
    <span aria-live="polite">{index+1} / {photos.length}</span>
    <IconButton label="Next image" onClick={()=>select(index+1)}><ChevronRight/></IconButton>
  </div>;
  const swipe={
    onTouchStart(event:React.TouchEvent) {
      const first=event.touches[0];
      touch.current=event.touches.length===1 && zoom===1 ? {x:first.clientX,y:first.clientY} : null;
    },
    onTouchEnd(event:React.TouchEvent) {
      if(!touch.current) return;
      const dx=event.changedTouches[0].clientX-touch.current.x;
      const dy=event.changedTouches[0].clientY-touch.current.y;
      touch.current=null;
      if(Math.abs(dx)>42 && Math.abs(dx)>Math.abs(dy)*1.4) select(index+(dx<0?1:-1));
    }
  };
  return <section className="product-gallery" aria-label="Product images">
    <div className="detail-photo">
      <button className="zoom-target" type="button" aria-label="Open full-screen preview" {...swipe} onClick={()=>setOpen(true)}>
        <img src={current.src} alt={current.alt}/>
        <span className="zoom-icon"><Maximize2 size={18}/></span>
      </button>
      {children}
    </div>
    <div className="gallery-strip">
      {photos.map((photo,i)=><button type="button" key={photo.src} aria-label={photo.alt} aria-pressed={index===i} onClick={()=>select(i)}>
        <img src={photo.src} alt=""/>
      </button>)}
      {!open&&controls}
    </div>
    {open&&<Modal title={design.name} className="gallery-viewer" close={()=>{setOpen(false);setZoom(1);}}>
      <div ref={pan} className="gallery-pan" key={index} {...swipe}>
        <img src={current.src} alt={current.alt} style={{width:zoom*100+'%',height:zoom*100+'%'}}/>
      </div>
      <div className="gallery-tools">
        {controls}
        <button className="icon-button" type="button" aria-label="Zoom out" disabled={zoom===1} onClick={()=>setZoom(zoom-1)}><ZoomOut/></button>
        <span>{zoom}&times;</span>
        <button className="icon-button" type="button" aria-label="Zoom in" disabled={zoom===4} onClick={()=>setZoom(zoom+1)}><ZoomIn/></button>
      </div>
    </Modal>}
  </section>;
}
