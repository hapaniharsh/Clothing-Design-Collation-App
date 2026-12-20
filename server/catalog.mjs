const names = ['Heritage Floral Neckline', 'Gulab Vine', 'Midnight Garden', 'Lavender Sequin Trail', 'Royal Zari Neckline', 'Turquoise Bloom', 'Golden Paisley', 'Rose Border', 'Kutch Floral Panel', 'Lilac Blossom', 'Bridal Daman', 'Meadow Vine'];
const numbers = ['1706831','1310789','1310774','1706842','1310796','1310802','1706850','1310816','1310822','1706858','1310836','1310841'];
const categoryNames = ['PATCH DESIGN','Bhugali Design','DORI CODING-26','SEQUIN-26','MULTI-NECK-PENAL-KURATI-26','TOP-SUIT-DAMAN26'];
const photos = [1,2,3,4,5,6].map(n => '/media/design-' + n + '.jpg');
const types = ['Sequence3mm','Floral Thread','Dori Coding','Sequin','Multi-Neck','Zari'];
export const categories = categoryNames.map((name,i) => ({ id: 'category-' + (i + 1), name, image: photos[i] }));
export const products = names.map((name,i) => ({
  id:numbers[i], name, category:categories[i % 6].id, image:photos[i % 6], preview:photos[i % 6],
  type:types[i % 6], format:i % 3 === 2 ? 'DST' : 'EMB', original:[250,300,275,350,400,250][i%6],
  price:[225,250,225,295,350,200][i%6], description:'A detailed machine embroidery design for kurti necklines, panels, and occasionwear. Check the design dimensions and hoop compatibility before stitching.', file:'', demo:true
}));
export const bulk = ['150091','150087','150085','150081','150084','150083'].map((id,i) => ({
  id, name:['Floral Atelier','Heritage Necklines','Festive Needlework','Sequin Edit','Daman Collection','Zari Classics'][i],
  category:categories[i].id, image:photos[i], items:[0,1,2,3].map(n=>numbers[(i+n)%numbers.length]),
  format:'ZIP', type:'Design collection', price:649+i*50, original:900+i*50, description:'A curated collection of coordinated machine embroidery designs.', file:'', demo:true
}));
export const packages = [
  {id:'24',name:'Package 24',price:2000,quantity:10,months:3},
  {id:'21',name:'Package 21',price:5000,quantity:50,months:12},
  {id:'19',name:'Package 19',price:10500,quantity:70,months:12},
  {id:'5',name:'Package 5',price:5400,quantity:30,months:6}
];
export const banners = [
  {id:'new',label:'THE EMBROIDERY MARKETPLACE',title:'Discover Your Next Embroidery Design',description:'Find machine-ready embroidery designs for your next creation, from intricate florals to festive collections.',button:'Explore Designs',link:'/designs',image:'/media/hero-model.png'},
  {id:'bulk',label:'CURATED COLLECTIONS',title:'More designs.\nEndless possibilities.',description:'Explore coordinated embroidery designs in one download.',button:'Shop Bulk Designs',link:'/bulk',image:photos[4]},
  {id:'offers',label:'DESIGN PACKAGES',title:'Make more\nwith every stitch.',description:'Choose a design package and redeem credits as you create.',button:'View Packages',link:'/packages',image:photos[2]}
];
export const notifications = [
  {id:'launch',title:'New embroidery designs are here',description:'Explore the latest designs in the marketplace.',date:'2026-12-10',link:'/designs'},
  {id:'offer',title:'Explore our design packages',description:'Save on your next collection with design credits.',date:'2026-12-08',link:'/packages'},
  {id:'welcome',title:'Welcome to M Tanish',description:'Learn how to purchase, redeem, and download designs.',date:'2026-12-06',link:'/how-to-use'}
];
export const settings = [{id:'company',logo:'',phone:'',email:'',telegram:'',whatsapp:''}];

const lotusCover='/media/lotus-00001-panel.png';
categories.push({id:'kurti-embroidery-design',name:'Kurti Embroidery Design',image:lotusCover});
products.push({
  id:'00001', name:'Lotus Embroidery Kurti', category:'kurti-embroidery-design',
  type:'Kurti Embroidery Design', colour:'Black', embroideryColour:'Pink and Silver',
  price:200, original:200, image:lotusCover, createdAt:'2026-12-20T00:00:00.000Z',
  description:'Elegant lotus embroidery kurti design featuring intricate floral patterns, decorative neckline embroidery, delicate scattered lotus motifs and a beautifully detailed bottom border in pink and silver.',
  gallery:[
    {src:'/media/lotus-00001-kurti.png',alt:'Complete kurti product preview'},
    {src:'/media/lotus-00001-palazzo.png',alt:'Model wearing the black kurti with palazzo pants'}
  ],
  format:'Pending', file:'', awaitingFile:true
});
