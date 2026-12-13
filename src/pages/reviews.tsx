import { useEffect, useState, type FormEvent } from 'react';
import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Empty, Modal, PageTitle } from '../components';
import { useShop } from '../context';
import { api, date, message, type Review } from '../model';

export function ReviewCards({reviews}:{reviews:Review[]}) {
  return <div className="review-cards">{reviews.map(review=><article key={review.id}>
    <div className="review-stars" aria-label={review.rating+' out of 5 stars'}>{Array.from({length:5},(_,index)=><Star key={index} size={15} fill={index<review.rating?'currentColor':'none'}/>)}</div>
    <p>{review.body}</p>
    <div className="review-person"><span aria-hidden="true">{review.avatar?<img src={review.avatar} alt="" loading="lazy"/>:review.name[0]}</span><div><strong>{review.name}</strong><small>Verified buyer · {date(review.created)}</small></div></div>
  </article>)}</div>;
}

export function ReviewsPage() {
  const [reviews,setReviews]=useState<Review[]>();
  const [error,setError]=useState('');
  useEffect(()=>{void api<Review[]>('/reviews').then(setReviews).catch(error=>setError(message(error)));},[]);
  return <><PageTitle title="Customer Reviews" description="Read feedback from verified buyers."/>
    {reviews?.length ? <ReviewCards reviews={reviews}/> : <Empty title={error||(!reviews?'Loading reviews…':'No verified reviews yet')} action={<Link className="button outline" to="/downloads">View My Orders</Link>}/>}
  </>;
}

export function ReviewOrder({item,close}:{item:string;close:()=>void}) {
  const {notify}=useShop();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try{
      await api('/reviews/'+encodeURIComponent(item),'PUT',{rating:Number(data.get('rating')),body:data.get('review')});
      close();
      notify('Your review was saved.');
    }catch(error){setError(message(error));}
    finally{setBusy(false);}
  }
  return <Modal title={'Review design #'+item} close={close}><form className="form-stack" onSubmit={submit}>
    <label>Rating<select name="rating" defaultValue="" required><option value="" disabled>Select a rating</option>{[5,4,3,2,1].map(value=><option key={value} value={value}>{value} out of 5</option>)}</select></label>
    <label>Review<textarea name="review" required minLength={10} maxLength={600}/></label>
    {error&&<p role="alert">{error}</p>}<button className="button" disabled={busy}>Save Review</button>
  </form></Modal>;
}
