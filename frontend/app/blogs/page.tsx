// 'use client'
// import React, { useState, useEffect } from 'react';
// import { Search, Loader2, ShoppingCart, Menu, X } from 'lucide-react';
// import Link from 'next/link';
// import { UserButton, useUser } from '@clerk/nextjs';
// import { motion } from 'framer-motion';
// import { Button } from '@/components/ui/button';
// import Image from 'next/image';
// import logo from "../../public/images/logo.png"


// interface Article {
//   urlToImage: string;
//   title: string;
//   description: string;
//   publishedAt: string;
//   author: string;
//   url: string;
//   source: string;
// }

// const BlogPage = () => {
//   const [articles, setArticles] = useState<Article[]>([]); // Correct type for articles
//   const [featuredArticle, setFeaturedArticle] = useState<Article | null>(null); // Change to 
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState<string | null>(null);
//   const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false);
//   const [searchTerm, setSearchTerm] = useState('sustainable living');
//   const { user } = useUser();

//   useEffect(() => {
//     const fetchNews = async () => {
//       try {
//         setLoading(true);
//         const response = await fetch(
//           ``
//         );
//         const data = await response.json();
//         if (data.status === 'ok') {
//           // Set the first article as featured and rest in the grid
//           const [featured, ...rest] = data.articles;
//           setFeaturedArticle(featured);
//           setArticles(rest.slice(0, 6)); // Get next 6 articles for the grid
//         } else {
//           setError('Failed to fetch articles');
//         }
//       } catch (err) {
//         setError('Failed to fetch articles');
//       } finally {
//         setLoading(false);
//       }
//     };

//     fetchNews();
//   }, [searchTerm]);

//   return (
//     <div className="w-full mb-8">
//        <header className="text-emerald-600 shadow-md bg-inherit">
//         <div className="container mx-auto px-4 py-6 flex justify-between items-center">
//           <div className="flex items-center space-x-2">
//             <Image src={logo} alt="Green Guide" className="w-48" />
//             {/* <Leaf className="w-8 h-8" />
//             <span className="text-2xl font-bold">Green Guide</span> */}
//           </div>
//           <nav className="hidden md:flex space-x-6">
//             <a href="/home" className="hover:text-emerald-600 text-emerald-700 transition-colors">Home</a>
//             <a href="/products" className="hover:text-emerald-600 text-emerald-700 transition-colors">Products</a>
//             <a href="/analytics" className="hover:text-emerald-600 text-emerald-700 transition-colors">Analytics</a>
//             <a href="/blog" className="hover:text-emerald-600 text-emerald-700 transition-colors">Blog</a>
//             <a href="/chatbot" className="hover:text-emerald-600 text-emerald-700 transition-colors">Green Genie</a>
//           </nav>
//           <div className="flex items-center space-x-4">
//             <Link href="/cart">
//               <ShoppingCart className="w-6 h-6 cursor-pointer text-emerald-700 hover:text-emerald-500 transition-colors" />
//             </Link>
//             <UserButton />
//             <Link href="/profile">
//               <Button variant="link" className="px-0">
//               {user ? (
//                 <span className="text-emerald-800 font-semibold">{`${user.fullName}`}</span>
//               ) : (
//                 <span className="text-gray-500">Not signed in</span>
//               )}
//               </Button>
//             </Link>
//             <button
//               className="md:hidden"
//               onClick={() => setIsMenuOpen(!isMenuOpen)}
//             >
//               {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
//             </button>
//           </div>
//         </div>
//         {isMenuOpen && (
//           <motion.nav
//             initial={{ opacity: 0, y: -20 }}
//             animate={{ opacity: 1, y: 0 }}
//             exit={{ opacity: 0, y: -20 }}
//             className="md:hidden bg-emerald-700 py-4"
//           >
//             <div className="container mx-auto px-4 flex flex-col space-y-2">
//               <a href="/home" className="hover:text-emerald-200 text-white transition-colors">Home</a>
//               <a href="/products" className="hover:text-emerald-200 text-white transition-colors">Products</a>
//               <a href="/analytics" className="hover:text-emerald-200 text-white transition-colors">Analytics</a>
//               <a href="/blog" className="hover:text-emerald-200 text-white transition-colors">Blog</a>
//               <a href="/chatbot" className="hover:text-emerald-200 text-white transition-colors">Green Genie</a>
//             </div>
//           </motion.nav>
//         )}
//       </header>
//       {/* Header Section */}
//       <div className="mb-12 mt-12 mx-auto max-w-7xl">
//         <h1 className="text-4xl font-bold text-gray-900 mb-4">Eco-Friendly Living Blog</h1>
//         <p className="text-xl text-gray-600">Discover sustainable living tips, product insights, and environmental news</p>
//       </div>

//       {/* Search and Filter Section */}
//       <div className="mb-8 flex flex-col sm:flex-row gap-4 justify-between items-center mx-auto max-w-7xl">
//         <div className="relative w-full sm:w-96">
//           <input
//             type="text"
//             value={searchTerm}
//             onChange={(e) => setSearchTerm(e.target.value)}
//             placeholder="Search articles..."
//             className="w-full px-4 py-2 border rounded-lg pr-10"
//           />
//           <Search className="absolute right-3 top-2.5 text-gray-400" size={20} />
//         </div>
//         <div className="flex gap-2">
//           <select className="px-4 py-2 border rounded-lg bg-white">
//             <option>All Categories</option>
//             <option>Sustainability</option>
//             <option>Innovation</option>
//             <option>Education</option>
//           </select>
//         </div>
//       </div>

//       {/* Loading State */}
//       {loading && (
//         <div className="flex justify-center items-center h-64">
//           <Loader2 className="animate-spin h-8 w-8 text-green-600" />
//         </div>
//       )}

//       {/* Error State */}
//       {error && (
//         <div className="text-center text-red-600 py-8">
//           <p>{error}</p>
//         </div>
//       )}

//       {!loading && !error && (
//         <>
//           {/* Featured Post */}
//           {featuredArticle && (
//             <div className="mb-12">
//               <div className="relative rounded-xl overflow-hidden">
//                 <img 
//                   src={featuredArticle.urlToImage || "/api/placeholder/1200/600"}
//                   alt="Featured post" 
//                   className="w-full h-96 object-cover"
//                   onError={(e) => {
//                     e.target.src = "/api/placeholder/1200/600";
//                   }}
//                 />
//                 <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black to-transparent p-6">
//                   <span className="text-white text-sm font-medium bg-green-500 px-3 py-1 rounded-full">Featured</span>
//                   <h2 className="text-3xl font-bold text-white mt-2">{featuredArticle.title}</h2>
//                   <p className="text-gray-200 mt-2">{featuredArticle.description}</p>
//                   <div className="flex items-center gap-3 mt-4">
//                     <span className="text-gray-300">By {featuredArticle.author || 'Unknown'}</span>
//                     <span className="text-gray-300">•</span>
//                     <span className="text-gray-300">
//                       {new Date(featuredArticle.publishedAt).toLocaleDateString()}
//                     </span>
//                   </div>
//                 </div>
//               </div>
//             </div>
//           )}

//           {/* Blog Grid */}
//           <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
//             {articles.map((article, index) => (
//               <article key={index} className="bg-white rounded-xl overflow-hidden shadow-lg">
//                 <img 
//                   src={article.urlToImage || "/api/placeholder/800/400"}
//                   alt={article.title}
//                   className="w-full h-48 object-cover"
//                   onError={(e) => {
//                     e.target.src = "/api/placeholder/800/400";
//                   }}
//                 />
//                 <div className="p-6">
//                   <div className="flex items-center gap-2 mb-2">
//                     <span className="text-sm font-medium text-green-600">{article.source.name}</span>
//                     <span className="text-gray-400">•</span>
//                     <span className="text-sm text-gray-500">
//                       {new Date(article.publishedAt).toLocaleDateString()}
//                     </span>
//                   </div>
//                   <h3 className="text-xl font-bold text-gray-900 mb-2">{article.title}</h3>
//                   <p className="text-gray-600 mb-4">{article.description?.slice(0, 120)}...</p>
//                   <div className="flex items-center justify-between">
//                     <span className="text-sm text-gray-500">By {article.author || 'Unknown'}</span>
//                     <a 
//                       href={article.url}
//                       target="_blank"
//                       rel="noopener noreferrer"
//                       className="text-green-600 hover:text-green-700 font-medium"
//                     >
//                       Read More →
//                     </a>
//                   </div>
//                 </div>
//               </article>
//             ))}
//           </div>

//           {/* Pagination */}
//           <div className="mt-12 flex justify-center gap-2">
//             <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">Previous</button>
//             <button className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">1</button>
//             <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">2</button>
//             <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">3</button>
//             <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">Next</button>
//           </div>
//         </>
//       )}
//     </div>
//   );
// };

// export default BlogPage;
'use client'
import React, { useState } from 'react';
import { Search, Loader2 } from 'lucide-react';

const BlogPage = () => {
  const [articles, setArticles] = useState([]);
  const [featuredArticle, setFeaturedArticle] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('sustainable living');

  const fetchNews = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        ``
      );
      const data = await response.json();
      if (data.status === 'ok') {
        const [featured, ...rest] = data.articles;
        setFeaturedArticle(featured);
        setArticles(rest.slice(0, 6)); // Get next 6 articles for the grid
      } else {
        setError('Failed to fetch articles');
      }
    } catch (err) {
      setError('Failed to fetch articles');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header Section */}
      <div className="mb-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Eco-Friendly Living Blog</h1>
        <p className="text-xl text-gray-600">Discover sustainable living tips, product insights, and environmental news</p>
      </div>

      {/* Search and Filter Section */}
      <div className="mb-8 flex flex-col sm:flex-row gap-4 justify-between items-center">
        <div className="relative w-full sm:w-96">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search articles..."
            className="w-full px-4 py-2 border rounded-lg pr-10"
          />
          <Search className="absolute right-3 top-2.5 text-gray-400" size={20} />
        </div>
        <button
          onClick={fetchNews}
          className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
        >
          Search
        </button>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex justify-center items-center h-64">
          <Loader2 className="animate-spin h-8 w-8 text-green-600" />
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="text-center text-red-600 py-8">
          <p>{error}</p>
        </div>
      )}

      {!loading && !error && (
        <>
          {/* Featured Post */}
          {featuredArticle && (
            <div className="mb-12">
              <div className="relative rounded-xl overflow-hidden">
                <img 
                  src={featuredArticle.urlToImage || "/api/placeholder/1200/600"}
                  alt="Featured post" 
                  className="w-full h-96 object-cover"
                  onError={(e) => {
                    e.target.src = "/api/placeholder/1200/600";
                  }}
                />
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black to-transparent p-6">
                  <span className="text-white text-sm font-medium bg-green-500 px-3 py-1 rounded-full">Featured</span>
                  <h2 className="text-3xl font-bold text-white mt-2">{featuredArticle.title}</h2>
                  <p className="text-gray-200 mt-2">{featuredArticle.description}</p>
                  <div className="flex items-center gap-3 mt-4">
                    <span className="text-gray-300">By {featuredArticle.author || 'Unknown'}</span>
                    <span className="text-gray-300">•</span>
                    <span className="text-gray-300">
                      {new Date(featuredArticle.publishedAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Blog Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {articles.map((article, index) => (
              <article key={index} className="bg-white rounded-xl overflow-hidden shadow-lg">
                <img 
                  src={article.urlToImage || "/api/placeholder/800/400"}
                  alt={article.title}
                  className="w-full h-48 object-cover"
                  onError={(e) => {
                    e.target.src = "/api/placeholder/800/400";
                  }}
                />
                <div className="p-6">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm font-medium text-green-600">{article.source.name}</span>
                    <span className="text-gray-400">•</span>
                    <span className="text-sm text-gray-500">
                      {new Date(article.publishedAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">{article.title}</h3>
                  <p className="text-gray-600 mb-4">{article.description?.slice(0, 120)}...</p>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-500">By {article.author || 'Unknown'}</span>
                    <a 
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-green-600 hover:text-green-700 font-medium"
                    >
                      Read More →
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Pagination */}
          <div className="mt-12 flex justify-center gap-2">
            <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">Previous</button>
            <button className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">1</button>
            <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">2</button>
            <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">3</button>
            <button className="px-4 py-2 border rounded-lg hover:bg-gray-50">Next</button>
          </div>
        </>
      )}
    </div>
  );
};

export default BlogPage;