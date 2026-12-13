import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, ChevronDown, Facebook, Instagram, Mail, MapPin, MessageCircle, Phone, Send, Youtube } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from '../components';
import { useShop } from '../context';
import { api, brandName, message } from '../model';

function FooterColumn({title,children}:{title:string;children:ReactNode}) {
  return <details className="footer-column" open><summary>{title}<ChevronDown size={15}/></summary><div>{children}</div></details>;
}

export function HomeFooter() {
  const {catalog}=useShop();
  const company=catalog.settings[0];
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  async function subscribe(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget;
    const email=new FormData(form).get('email');
    setBusy(true);
    setStatus('');
    try{await api('/newsletter','POST',{email});form.reset();setStatus('You’re subscribed.');}
    catch(error){setStatus(message(error));}
    finally{setBusy(false);}
  }
  const socials=[
    {title:'Instagram',href:company?.instagram,icon:Instagram},{title:'Facebook',href:company?.facebook,icon:Facebook},
    {title:'YouTube',href:company?.youtube,icon:Youtube},{title:'WhatsApp',href:company?.whatsapp,icon:MessageCircle},
  ];
  return <footer className="editorial-footer">
    <section className="newsletter"><div className="newsletter-icon"><Mail size={23} strokeWidth={1.65}/></div><h2>Sign up for our newsletter</h2><p>Get new embroidery designs and offers in your inbox.</p><form onSubmit={subscribe}>
      <label className="sr-only" htmlFor="newsletter-email">Newsletter email address</label><input id="newsletter-email" name="email" type="email" maxLength={254} required autoComplete="email" placeholder="Enter your email address"/><button className="button" disabled={busy}>Subscribe <ArrowRight size={17}/></button>
    </form>{status&&<p className="newsletter-status" role="status">{status}</p>}</section>
    <div className="footer-grid">
      <div className="footer-about"><Link to="/" aria-label={brandName+' home'}><Brand/></Link><p>Machine embroidery designs, stitch previews, and downloadable files for your next creation.</p>
        <div className="footer-socials">{socials.filter(social=>social.href).map(({title,href,icon:Icon})=><a href={href} key={title} target="_blank" rel="noreferrer" aria-label={title}><Icon size={17}/></a>)}</div>
      </div>
      <FooterColumn title="Shop"><Link to="/categories">Categories</Link><Link to="/bulk">Bulk Design</Link><Link to="/designs">Latest Designs</Link><Link to="/packages">Buy Package</Link></FooterColumn>
      <FooterColumn title="My Account"><Link to="/profile">My Profile</Link><Link to="/wallet">My Balance</Link><Link to="/downloads">My Orders</Link><Link to="/favourites">Favourite</Link><Link to="/downloads">Download</Link></FooterColumn>
      <FooterColumn title="Legal"><Link to="/privacy">Privacy Policy</Link><Link to="/terms">Terms &amp; Conditions</Link><Link to="/contact">Help and Support</Link></FooterColumn>
      <FooterColumn title="Contact">
        {company?.address&&<p><MapPin size={15}/>{company.address}</p>}
        {company?.phone&&<a href={'tel:'+company.phone}><Phone size={15}/>{company.phone}</a>}
        {company?.email&&<a href={'mailto:'+company.email}><Mail size={15}/>{company.email}</a>}
        {company?.telegram&&<a href={company.telegram} target="_blank" rel="noreferrer"><Send size={15}/>Telegram</a>}
        {company?.whatsapp&&<a href={company.whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={15}/>WhatsApp</a>}
        <Link to="/contact">Contact &amp; support</Link>
      </FooterColumn>
    </div>
    <div className="footer-copyright">© {new Date().getFullYear()} {brandName}. All rights reserved.</div>
  </footer>;
}
